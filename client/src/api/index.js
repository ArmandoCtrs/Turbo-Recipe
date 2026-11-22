/*
We're going to use this directory to store all of our API calls.
Every time we need to talk to the backend, the server needs to call fetch("/api/...") to get the data.
But since this is cumbersome to do over and over again, instead, we'll create some easy-to-use functions in this file.
These functions will be called on the individual pages and handle all the fetching for us.
*/

import { useState, useEffect } from "react";

<<<<<<< HEAD
<<<<<<< HEAD
=======
import SAMPLE_RECIPES from "../../../sample_data/recipes.json";

=======
>>>>>>> 4142b63 (Add the actual useRecipes fetch call (yay!!))
// catch errors
async function handleResponse(response, fallbackMessage) {
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const err = new Error(body.message ?? fallbackMessage);
        err.status = response.status;
        throw err;
    }
    return await response.json();
}


>>>>>>> 1e2def6 (Switch shopping list API to take recipe IDs; add API methods on frontend)
export function useRecipes() {
    const [recipes, setRecipes] = useState(null);

    useEffect(() => {
<<<<<<< HEAD
        let cancelled = false;

        fetch("/api/recipes")
            .then(async (response) => {
                if (!response.ok) {
                    const body = await response.json().catch(() => ({}));
                    throw new Error(body.error ?? "Unable to load recipes.");
                }
                return response.json();
            })
            .then((data) => {
                if (!cancelled) setRecipes(data);
            })
            .catch((error) => {
                console.error(error);
                if (!cancelled) setRecipes([]);
            });

        return () => {
            cancelled = true;
        };
=======
        (async () => {
            const response = await fetch(`/api/recipes`);
            setRecipes(await response.json())
        })(); 
>>>>>>> 4142b63 (Add the actual useRecipes fetch call (yay!!))
    }, []);

    return recipes;
};

/* From Albert: Added function to fetch only a single recipe by its ID. I have it so that the 
   function throws an error if the recipe cannot be loaded, and the URL displays the recipe ID in the endpoint.
   This was also a part of the code that CoPilot generated as part of RecipeDetail's functionality. See the prompt at the top of RecipeDetail.jsx for reference. */
export async function getRecipe(recipeId) {
    const response = await fetch(`/api/recipes/${encodeURIComponent(recipeId)}`);
    return handleResponse(response, "Unable to load recipe.");
}

const listsUrl = (userId) => `/api/users/${encodeURIComponent(userId)}/shopping-lists`;


// Create a new shopping list from an array of recipe IDs
export async function createShoppingList(userId, name, recipeIds) {
    const response = await fetch(`${listsUrl(userId)}/new`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, recipes: recipeIds }),
    });
    return handleResponse(response, "Unable to create shopping list.");
}

// Get all of a user's shopping lists.
export async function getShoppingLists(userId) {
    const response = await fetch(listsUrl(userId));
    return handleResponse(response, "Unable to load shopping lists.");
}

// Get one shopping list by id.
export async function getShoppingList(userId, listId) {
    const response = await fetch(`${listsUrl(userId)}/${encodeURIComponent(listId)}`);
    return handleResponse(response, "Unable to load shopping list.");
}

// Delete a shopping list. Resolves to { message: "Success" }.
export async function deleteShoppingList(userId, listId) {
    const response = await fetch(`${listsUrl(userId)}/${encodeURIComponent(listId)}`, {
        method: "DELETE",
    });
    return handleResponse(response, "Unable to delete shopping list.");
}

async function favoriteRequest(path, method) {
    const response = await fetch(path, {
        method,
        credentials: "include",
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {

        // For whatever reason, if the user is not authenticated during a given session, such as if the backend is terminated and restarts, the user will get a 401 response and ask to re-login.
        if (response.status === 401 && method === "GET") {
            throw new Error("Expired session, unable to get favorites. Please re-login.");
        }
        throw new Error(body.error ?? "Unable to manage favorite.");
    }
    return body;
}

export async function getFavorites() {
    const body = await favoriteRequest("/api/recipes/favorites", "GET");
    if (!Array.isArray(body.favorites)) {
        throw new Error("Invalid favorites response.");
    }
    return body.favorites;
}

export async function getFavorite(recipeId) {
    const body = await favoriteRequest(`/api/recipes/${encodeURIComponent(recipeId)}/favorite`, "GET");
    return body.favorite;
}

export async function setFavorite(recipeId, favorite) {
    const body = await favoriteRequest(
        `/api/recipes/${encodeURIComponent(recipeId)}/favorite`,
        favorite ? "PUT" : "DELETE"
    );
    return body.favorite;
}

export async function createRecipe(recipe) {
    const response = await fetch("/api/recipes", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify(recipe)
    });

    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(body.error ?? "Unable to add recipe.");
    }

    return body.recipe;
}

async function changeRecipe(recipeId, method, recipe) {
    const response = await fetch(`/api/recipes/${encodeURIComponent(recipeId)}`, {
        method,
        credentials: "include",
        ...(recipe && {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(recipe)
        })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error ?? "Unable to modify recipe.");
    return body;
}

export function updateRecipe(recipeId, recipe) {
    return changeRecipe(recipeId, "PUT", recipe);
}

export function deleteRecipe(recipeId) {
    return changeRecipe(recipeId, "DELETE");
}
