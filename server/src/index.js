import path from "path";
import express from "express";
import session from 'express-session';
import MongoStore from "connect-mongo";
import bodyParser from 'body-parser';
import dotenv from "dotenv";
import { MongoClient, ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import { GoogleGenAI } from "@google/genai";
import { createShoppingList, resolveRecipes, validateRecipeList } from "./shopping-list/index.js";

export function favoritesRouter(userCollection, recipeCollection, client) {
    const router = express.Router();

    router.use(["/favorites", "/:recipeId/favorite"], (req, res, next) => {
        if (!req.session.user || !ObjectId.isValid(req.session.user.id)) {
            return res.status(401).json({ error: "Please log in to manage favorites." });
        }
        next();
    });

    router.use("/:recipeId/favorite", (req, res, next) => {
        if (!ObjectId.isValid(req.params.recipeId)) {
            return res.status(400).json({ error: "Invalid recipe ID." });
        }
        next();
    });

    async function loadFavorites(userId) {
        const user = await userCollection.findOne(
            { _id: new ObjectId(userId) },
            { projection: { favorites: 1 } }
        );
        if (!user) return null;
        if (user.favorites !== undefined && !Array.isArray(user.favorites)) {
            throw new Error("User favorites is not an array.");
        }
        return user.favorites ?? [];
    }

    router.get("/favorites", async (req, res) => {
        try {
            const favorites = await loadFavorites(req.session.user.id);
            if (favorites === null) {
                return res.status(404).json({ error: "User not found." });
            }
            res.json({ favorites: favorites.filter((id) => id instanceof ObjectId).map(String) });
        } catch (error) {
            console.error("Failed to load favorites:", error);
            res.status(500).json({ error: "Unable to load favorites." });
        }
    });

    router.get("/:recipeId/favorite", async (req, res) => {
        try {
            const favorites = await loadFavorites(req.session.user.id);
            if (favorites === null) {
                return res.status(404).json({ error: "User not found." });
            }
            const recipeId = new ObjectId(req.params.recipeId);
            res.json({ favorite: favorites.some((id) => id instanceof ObjectId && id.equals(recipeId)) });
        } catch (error) {
            console.error("Failed to load favorite:", error);
            res.status(500).json({ error: "Unable to load favorite status." });
        }
    });

    router.put("/:recipeId/favorite", async (req, res) => {
        try {
            const recipeId = new ObjectId(req.params.recipeId);
            const session = client.startSession();
            let outcome;
            try {
                outcome = await session.withTransaction(async () => {
                    // This write serializes favoriting with deletion of the same recipe.
                    const recipe = await recipeCollection.updateOne(
                        { _id: recipeId },
                        { $inc: { favoriteRevision: 1 } },
                        { session }
                    );
                    if (!recipe.matchedCount) return "recipe-not-found";
                    const user = await userCollection.updateOne(
                        { _id: new ObjectId(req.session.user.id) },
                        { $addToSet: { favorites: recipeId } },
                        { session }
                    );
                    return user.matchedCount ? "ok" : "user-not-found";
                });
            } finally {
                await session.endSession();
            }
            if (outcome === "recipe-not-found") {
                return res.status(404).json({ error: "Recipe not found." });
            }
            if (outcome === "user-not-found") {
                return res.status(404).json({ error: "User not found." });
            }
            res.json({ favorite: true });
        } catch (error) {
            console.error("Failed to favorite recipe:", error);
            res.status(500).json({ error: "Unable to favorite recipe." });
        }
    });

    router.delete("/:recipeId/favorite", async (req, res) => {
        try {
            const result = await userCollection.updateOne(
                { _id: new ObjectId(req.session.user.id) },
                { $pull: { favorites: new ObjectId(req.params.recipeId) } }
            );
            if (!result.matchedCount) {
                return res.status(404).json({ error: "User not found." });
            }
            res.json({ favorite: false });
        } catch (error) {
            console.error("Failed to unfavorite recipe:", error);
            res.status(500).json({ error: "Unable to unfavorite recipe." });
        }
    });

    return router;
}

function recipeFields(body) {
    if (!body || typeof body !== "object") return null;
    const { name, description, ingredients, instructions, tags } = body;
    if (
        typeof name !== "string" || !name.trim() ||
        (description !== undefined && typeof description !== "string") ||
        !Array.isArray(ingredients) || ingredients.length === 0 ||
        ingredients.some((ingredient) => typeof ingredient !== "string" || !ingredient.trim()) ||
        typeof instructions !== "string" || !instructions.trim() ||
        (tags !== undefined && (!Array.isArray(tags) || tags.some((tag) => typeof tag !== "string")))
    ) return null;

    return {
        name: name.trim(),
        description: description?.trim() || "",
        ingredients: ingredients.map((ingredient) => ingredient.trim()),
        instructions: instructions.trim(),
        tags: (tags ?? []).map((tag) => tag.trim()).filter(Boolean)
    };
}

export function recipeEditRouter(userCollection, recipeCollection, client) {
    const router = express.Router();

    function requireRecipeAuthorSession(req, res, next) {
        if (!req.session.user || !ObjectId.isValid(req.session.user.id)) {
            return res.status(401).json({ error: "Please log in to modify recipes." });
        }
        if (!ObjectId.isValid(req.params.recipeId)) {
            return res.status(400).json({ error: "Invalid recipe ID." });
        }
        next();
    }

    router.put("/:recipeId", requireRecipeAuthorSession, async (req, res) => {
        const fields = recipeFields(req.body);
        if (!fields) return res.status(400).json({ error: "Please provide valid recipe fields." });

        const { description, ...requiredFields } = fields;
        const update = description
            ? { $set: { ...requiredFields, description } }
            : { $set: requiredFields, $unset: { description: "" } };
        try {
            const result = await recipeCollection.updateOne({
                _id: new ObjectId(req.params.recipeId),
                author: new ObjectId(req.session.user.id)
            }, update);
            if (!result.matchedCount) {
                return res.status(404).json({ error: "Recipe not found or you are not its author." });
            }
            res.json({ id: req.params.recipeId });
        } catch (error) {
            console.error("Failed to update recipe:", error);
            res.status(500).json({ error: "Unable to update recipe." });
        }
    });

    router.delete("/:recipeId", requireRecipeAuthorSession, async (req, res) => {
        const recipeId = new ObjectId(req.params.recipeId);
        const session = client.startSession();
        try {
            const deleted = await session.withTransaction(async () => {
                const result = await recipeCollection.deleteOne({
                    _id: recipeId,
                    author: new ObjectId(req.session.user.id)
                }, { session });
                if (!result.deletedCount) return false;
                await userCollection.updateMany(
                    { favorites: recipeId },
                    { $pull: { favorites: recipeId } },
                    { session }
                );
                return true;
            });
            if (!deleted) {
                return res.status(404).json({ error: "Recipe not found or you are not its author." });
            }
            res.json({ message: "Recipe deleted." });
        } catch (error) {
            console.error("Failed to delete recipe:", error);
            res.status(500).json({ error: "Unable to delete recipe." });
        } finally {
            await session.endSession();
        }
    });

    return router;
}

export async function createApp() {
    dotenv.config({ path: path.resolve(import.meta.dirname, "../../.env") });

    if (!(process.env.SESSION_SECRET && process.env.LLM_API_KEY && process.env.MONGODB_URI)) {
        throw new Error(".env file not properly configured. See .env.example for additional information");
    }

    const app = express();
    app.set("trust proxy", 1);
    const ai = new GoogleGenAI({ 
        apiKey: process.env.LLM_API_KEY,
        apiVersion: "v1beta"
    });

    // Parse request bodies
    app.use(bodyParser.json());
    app.use(bodyParser.urlencoded({ extended: true }));

    // Configure sessions
    app.use(session({
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        cookie: { secure: process.env.NODE_ENV === 'production', maxAge: 24 * 60 * 60 * 1000 } // 24 hours
    }));

    const client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();

    const database = client.db("db");
    const userCollection = database.collection("users");
    const recipeCollection = database.collection("recipes");
    const shoppingListCollection = database.collection("shopping-lists");

    if (process.env.VERCEL) app.set("trust proxy", 1);

    app.use(session({
        secret: sessionSecret,
        store: MongoStore.create({ client, dbName: "db" }),
        resave: false,
        saveUninitialized: false,
        cookie: { secure: isProduction, httpOnly: true, sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 }
    }));

    // Registration route used by Register.jsx to create a new user account. All fields are required, and it checks for email and username uniqueness, which is enforced by Atlas as well.
    app.post("/api/register", async (req, res) => {
        const { username, email, password, firstName, lastName } = req.body;
        const saltRounds = 10;

        if (
            typeof username !== "string" || !username.trim() ||
            typeof email !== "string" || !email.trim() ||
            typeof password !== "string" || !password ||
            typeof firstName !== "string" || !firstName.trim() ||
            typeof lastName !== "string" || !lastName.trim()
        ) {
            // Throw a code 400 if any of the registration fields are empty.
            return res.status(400).json({ error: "All registration fields are required." });
        }

        try {
            const normalizedUsername = username.trim();
            const normalizedEmail = email.trim().toLowerCase();
            const hashedPassword = await bcrypt.hash(req.body.password, saltRounds);

            const existingUser = await userCollection.findOne({
                $or: [
                    { username: normalizedUsername },
                    { email: normalizedEmail }
                ]
            });

            // Throw a code 409 (Conflict) if the username or email is already registered.
            if (existingUser) {
                return res.status(409).json({
                    error: "Username or email is already registered."
                });
            }

            const result = await userCollection.insertOne({
                username: normalizedUsername,
                email: normalizedEmail,
                password: hashedPassword,
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                favorites: []
            });

            const user = {
                id: result.insertedId,
                username: normalizedUsername,
                firstName: firstName.trim(),
                lastName: lastName.trim()
            };

            req.session.user = user;
            res.status(201).json({ message: "Registration successful.", user });
        } catch (error) {
            console.error("Failed to register user:", error);
            res.status(500).json({ error: "Unable to register." });
        }
    });

    // Login route
    app.post("/api/login", async (req, res) => {
        const user = await userCollection.findOne({
            username: req.body.username
        });

        if (!user) {
            return res.status(401).json({ message: "Invalid username or password." });
        }

        try {
            if (await bcrypt.compare(req.body.password, user.password)) {
                req.session.user = {
                    id: user._id,
                    username: user.username,
                    firstName: user.firstName,
                    lastName: user.lastName
                };
                res.json({
                    message: "Login successful",
                    user: req.session.user
                });
            } else {
                res.status(401).json({ message: "Invalid username or password." });
            }
        } catch {
            res.status(500).json({ message: "Error logging in." });
        }
    });

    // Protected route
    app.get('/api/profile', (req, res) => {
        // Check if user is logged in
        if (!req.session.user) {
            return res.status(401).json({ message: 'Unauthorized. Please ensure you are logged in, or re-login' });
        }

        res.json({ message: 'Profile accessed', user: req.session.user });
    });

    // Logout route
    app.post('/api/logout', (req, res) => {
        // Destroy session
        req.session.destroy((err) => {
            if (err) {
            return res.status(500).json({ message: 'Logout failed' });
            }
            res.json({ message: 'Logout successful' });
        });
    });

    const isProd = !process.argv.includes("--dev");
    const clientDist = path.resolve(import.meta.dirname, "../../client/dist");

    app.get("/api/ping", (req, res) => {
        res.json({ message: "up", timestamp: Date.now() });
    });

    app.use("/api/recipes", favoritesRouter(userCollection, recipeCollection, client));
    app.use("/api/recipes", recipeEditRouter(userCollection, recipeCollection, client));

    app.post("/api/recipes", async (req, res) => {
        if (!req.session.user) {
            return res.status(401).json({ error: "Unauthorized. Please ensure you are logged in, or re-login" });
        }

        const { name, description, ingredients, instructions, tags } = req.body;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            !Array.isArray(ingredients) ||
            ingredients.length === 0 ||
            ingredients.some((ingredient) => typeof ingredient !== "string" || !ingredient.trim()) ||
            typeof instructions !== "string" ||
            !instructions.trim() ||
            (tags !== undefined && !Array.isArray(tags))
        ) {
            return res.status(400).json({
                error: "Name, ingredients, and instructions are required."
            });
        }

        if (!ObjectId.isValid(req.session.user.id)) {
            return res.status(401).json({ error: "Invalid authenticated user." });
        }

        try {
            const result = await recipeCollection.insertOne({
                name: name.trim(),
                ...(typeof description === "string" && description.trim()
                    ? { description: description.trim() }
                    : {}),
                author: new ObjectId(req.session.user.id),
                ingredients: ingredients.map((ingredient) => ingredient.trim()),
                instructions: instructions.trim(),
                tags: Array.isArray(tags)
                    ? tags
                        .filter((tag) => typeof tag === "string")
                        .map((tag) => tag.trim())
                        .filter(Boolean)
                    : []
            });

            res.status(201).json({
                recipe: {
                    id: String(result.insertedId),
                    name: name.trim()
                }
            });
        } catch (error) {
            console.error("Failed to add recipe:", error);
            res.status(500).json({ error: "Unable to add recipe." });
        }
    });

    // From Albert: Added an endpoint for recipe fetches by ID,
    // allowing requests such as GET /api/recipes/r1 (the Classic Spaghetti Carbonara) possible.
    // After verifying with CoPilot that RecipeDetail correctly uses the new useRecipes() function in the API module, I asked it to help design the corresponding backend endpoint.
    app.get("/api/recipes/:recipeId", async (req, res, next) => {
        try {
            if (!ObjectId.isValid(req.params.recipeId)) {
                return res.status(400).json({ error: "Invalid recipe ID." });
            }

            const [recipe] = await recipeCollection.aggregate([
                { $match: { _id: new ObjectId(req.params.recipeId) } },
                {
                    $lookup: {
                        from: "users",
                        localField: "author",
                        foreignField: "_id",
                        as: "authorUser"
                    }
                },
                {
                    $project: {
                        _id: 1,
                        id: { $toString: "$_id" },
                        name: 1,
                        author: { $arrayElemAt: ["$authorUser.username", 0] },
                        authorId: { $toString: "$author" },
                        tags: 1,
                        description: 1,
                        ingredients: 1,
                        instructions: 1
                    }
                }
            ]).toArray();

            if (!recipe) {
                return res.status(404).json({ error: "Recipe not found." });
            }

            res.json({ ...recipe, id: String(recipe._id) });
        } catch (error) {
            next(error);
        }
    });

    app.get("/api/recipes", async (req, res, next) => {
        try {
            const results = await recipeCollection.aggregate([
                {
                    $lookup: {
                        from: "users",
                        localField: "author",
                        foreignField: "_id",
                        as: "authorUser"
                    }
                },
                {
                    $project: {
                        _id: 1,
                        id: { $toString: "$_id" },
                        name: 1,
                        author: { $arrayElemAt: ["$authorUser.username", 0] },
                        tags: 1,
                        description: 1,
                        ingredients: 1,
                        instructions: 1
                    }
                }
            ]).toArray();

            res.json(results.map((recipe) => ({
                ...recipe,
                id: String(recipe._id)
            })));
        } catch (error) {
            next(error);
        }
    });

    // DB document -> the JSON shape the frontend already expects
    function serializeShoppingList(doc) {
        return {
            id: String(doc._id),
            name: doc.name,
            user: String(doc.user),
            createdAt: doc.creationDate.getTime(),
            contents: doc.contents,
        };
    }

    // Every shopping list route requires the logged-in user to match :userId
    app.use("/api/users/:userId/shopping-lists", (req, res, next) => {
        const sessionId = req.session.user && String(req.session.user.id);
        if (!sessionId || sessionId !== req.params.userId || !ObjectId.isValid(sessionId)) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        next();
    });

    // Create a new shopping list
    app.post("/api/users/:userId/shopping-lists/new", async (req, res) => {
        try {
            const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
            if (!name || name.length > 100) {
                return res.status(400).json({ message: "A list name (max 100 characters) is required" });
            }

            // Fetch only the requested recipes. Malformed ids are skipped here, and
            // resolveRecipes then reports them as unknown. A DB failure in this block
            // is not caught below, so it correctly becomes a 500 instead of a 400.
            const requestedIds = Array.isArray(req.body.recipes)
                ? req.body.recipes
                    .filter((id) => typeof id === "string" && /^[0-9a-f]{24}$/i.test(id))
                    .map((id) => new ObjectId(id))
                : [];
            const found = await recipeCollection
                .find({ _id: { $in: requestedIds } }, { projection: { name: 1, ingredients: 1 } })
                .toArray();
            const allRecipes = found.map((r) => ({ ...r, id: String(r._id) }));

            let selected;
            try {
                selected = resolveRecipes(req.body.recipes, allRecipes);
            } catch (err) {
                console.log(err);
                return res.status(400).json({ message: "Invalid list of recipes" });
            }

            // Too many ingredients, an over-long ingredient, etc. is a client error, not a 500
            const problem = validateRecipeList(selected);
            if (problem) return res.status(400).json({ message: problem });

            const contents = await createShoppingList(selected, ai);

            const doc = {
                name,
                user: new ObjectId(req.session.user.id),
                creationDate: new Date(),
                contents,
            };
            const result = await shoppingListCollection.insertOne(doc);

            res.json(serializeShoppingList({ ...doc, _id: result.insertedId }));
        } catch (err) {
            console.error(err);
            res.status(err.status ?? 500).json({
                message: err.status ? err.message : "Something went wrong"
            });
        }
    });

    // Delete a shopping list
    app.delete("/api/users/:userId/shopping-lists/:listId", async (req, res) => {
        try {
            if (!ObjectId.isValid(req.params.listId)) {
                return res.status(404).json({ message: "Not found" });
            }

            const result = await shoppingListCollection.deleteOne({
                _id: new ObjectId(req.params.listId),
                user: new ObjectId(req.session.user.id),
            });

            if (!result.deletedCount) {
                return res.status(404).json({ message: "Not found" });
            }
            res.json({ message: "Success" });
        } catch (err) {
            console.error(err);
            res.status(500).json({ message: "Something went wrong" });
        }
    });

    // Get all of the user's shopping lists (oldest first, same as before)
    app.get("/api/users/:userId/shopping-lists", async (req, res) => {
        try {
            const lists = await shoppingListCollection
                .find({ user: new ObjectId(req.session.user.id) })
                .sort({ creationDate: 1 })
                .toArray();
            res.json(lists.map(serializeShoppingList));
        } catch (err) {
            console.error(err);
            res.status(500).json({ message: "Something went wrong" });
        }
    });

    // Get just one shopping list
    app.get("/api/users/:userId/shopping-lists/:listId", async (req, res) => {
        try {
            if (!ObjectId.isValid(req.params.listId)) {
                return res.status(404).json({ message: "Not found" });
            }

            const doc = await shoppingListCollection.findOne({
                _id: new ObjectId(req.params.listId),
            });

            if (!doc) {
                return res.status(404).json({ message: "Not found" });
            }
            if (!doc.user.equals(new ObjectId(req.session.user.id))) {
                return res.status(403).json({ message: "Forbidden" });
            }

            res.json(serializeShoppingList(doc));
        } catch (err) {
            console.error(err);
            res.status(500).json({ message: "Something went wrong" });
        }
    });

    // from mike: unknown /api/* paths should 404 as JSON, not fall through to index.html
    app.use("/api", (req, res) => {
        res.status(404).json({ error: "Not found." });
    });

    if (isProd) {
        app.use(express.static(clientDist));
        app.get("/{*splat}", (req, res) => {
            // since we're using JS routing, for ANY route, serve index.html
            // then, index.html will figure out from there what to render
            res.sendFile(path.join(clientDist, "index.html"));
        });
    } else {
        // from mike: I wrote in this section so nobody gets confused about how to run the
        // frontend and backend servers when making changes.
        app.get("/", (req, res) => {
            res.send(`
            <ul>
            <li>This is the <strong>dev backend server</strong>, used for active development.</li>
            <li>To see the app, you need to run the <strong>dev frontend server</strong> in another terminal window.</li>
            <li>Run "<code>npm run dev:client</code>" in another terminal window.</li>
            <li>Then, go to <a href='http://localhost:5173/'>http://localhost:5173/</a> to see the frontend.</li>
            <br/><br/>
            <li>If you wanted to run the production server instead, run "<code>npm run build</code>" and then "<code>npm run start</code>", and then refresh this page.</li>
            </ul>
            `
            );
        });
    }

    return app;
}

const app = await createApp();

export default app;

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
    app.listen(3001, () => {
        console.log("Server listening on port 3001");
        if (!process.argv.includes("--dev")) {
            console.log("Frontend link: http://localhost:3001");
        }
    });
}