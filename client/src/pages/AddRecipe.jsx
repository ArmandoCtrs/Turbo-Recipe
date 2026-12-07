import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Layout } from "../components/Layout";
import { createRecipe, deleteRecipe, getRecipe, updateRecipe } from "../api";
import { useAuth } from "../auth/useAuth";

const fieldStyle = {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    marginTop: 4,
    padding: "8px 10px",
    border: "1px solid #ccc",
    borderRadius: 4,
    font: "inherit",
    fontWeight: "normal",
};
const labelStyle = { margin: 0, fontWeight: 600, fontSize: 14 };
const secondaryButton = {
    padding: "6px 12px",
    border: "1px solid #ccc",
    borderRadius: 4,
    background: "#f5f5f5",
    cursor: "pointer",
};

export function AddRecipe() {
    const { recipeId } = useParams();
    const { user } = useAuth();
    const [loaded, setLoaded] = useState(null);

    useEffect(() => {
        if (!recipeId) return;
        let cancelled = false;
        getRecipe(recipeId)
            .then((recipe) => {
                if (!cancelled) setLoaded({ recipeId, recipe });
            })
            .catch((error) => {
                if (!cancelled) setLoaded({ recipeId, error: error.message });
            });
        return () => { cancelled = true; };
    }, [recipeId]);

    if (recipeId && loaded?.recipeId !== recipeId) {
        return <Layout><p>Loading recipe...</p></Layout>;
    }
    if (recipeId && (loaded.error || loaded.recipe.authorId !== user.id)) {
        return (
            <Layout>
                <p role="alert">{loaded.error || "Only the author can modify this recipe."}</p>
                <Link to={`/recipes/${recipeId}`}>Back to recipe</Link>
            </Layout>
        );
    }
    return <RecipeForm key={recipeId || "new"} recipe={recipeId ? loaded.recipe : null} />;
}

function RecipeForm({ recipe }) {
    const [title, setTitle] = useState(recipe?.name ?? "");
    const [description, setDescription] = useState(recipe?.description ?? "");
    const [ingredients, setIngredients] = useState(recipe?.ingredients ?? [""]);
    const [instructions, setInstructions] = useState(recipe?.instructions ?? "");
    const [tags, setTags] = useState(recipe?.tags.join(", ") ?? "");
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setSaving(true);

        try {
            const fields = {
                name: title.trim(),
                description: description.trim() || undefined,
                ingredients: ingredients,
                instructions: instructions.trim(),
                tags: tags
                    .split(",")
                    .map((tag) => tag.trim())
                    .filter(Boolean)
            };

            const result = recipe
                ? await updateRecipe(recipe.id, fields)
                : await createRecipe(fields);
            navigate(`/recipes/${result.id}`);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm("Delete this recipe permanently? This cannot be undone.")) return;
        setError("");
        setSaving(true);
        try {
            await deleteRecipe(recipe.id);
            navigate("/recipes", { replace: true });
        } catch (requestError) {
            setError(requestError.message);
            setSaving(false);
        }
    };

    //three additional functions to handle changing size of ingredients array
    function handleAdd() {
        setError("");
        const values = [...ingredients];
        values.push("");
        setIngredients(values);
    }

    function handleRemove(i) {
        setError("");
        const values = [...ingredients];
        if (values.length > 1) {
            values.splice(i, 1);
            setIngredients(values);
        } else {
            setError("Cannot delete item in single ingredient list!");
        }
    }

    function handleChange(i, event) {
        setError("");
        const values = [...ingredients];
        values[i] = event.target.value;
        setIngredients(values);
    }

    return (
        <Layout>
            <h1 style={{ width: "100%", margin: "0 auto 16px" }}>
                {recipe ? "Modify Recipe" : "Add Recipe"}
            </h1>
            <form
                onSubmit={handleSubmit}
                style={{ 
                    width: "100%", 
                    margin: "0 auto", 
                    display: "flex", 
                    flexDirection: "column", 
                    gap: 16,
                    minHeight: 0,
                    overflowY: "auto",
                    paddingRight: "16px",
                }}
            >
                {error && (
                    <p
                        role="alert"
                        style={{ margin: 0, padding: "8px 12px", background: "#fdecea", color: "#b71c1c", border: "1px solid #f5c6cb", borderRadius: 4 }}
                    >
                        {error}
                    </p>
                )}

                <p style={labelStyle}>
                    Title
                    <input
                        style={fieldStyle}
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        required
                    />
                </p>
                <p style={labelStyle}>
                    Description
                    <textarea
                        style={{ ...fieldStyle, minHeight: 70, resize: "vertical" }}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                    />
                </p>
                <div>
                    <p style={{ ...labelStyle, marginBottom: 4 }}>Ingredients</p>
                    {ingredients.map((ingredient, idx) => (
                        <div key={idx} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                            <input
                                style={{ ...fieldStyle, margin: 0, flex: 1 }}
                                type="text"
                                placeholder="Enter ingredient"
                                value={ingredient || ""}
                                onChange={(e) => handleChange(idx, e)}
                            />
                            <button style={secondaryButton} type="button" onClick={() => handleRemove(idx)}>
                                Delete
                            </button>
                        </div>
                    ))}
                    <button style={secondaryButton} type="button" onClick={() => handleAdd()}>
                        + Add Ingredient
                    </button>
                </div>
                <p style={labelStyle}>
                    Instructions
                    <textarea
                        style={{ ...fieldStyle, minHeight: 120, resize: "vertical" }}
                        value={instructions}
                        onChange={(event) => setInstructions(event.target.value)}
                        required
                    />
                </p>
                <p style={labelStyle}>
                    Tags (optional, comma-separated)
                    <input
                        style={fieldStyle}
                        value={tags}
                        onChange={(event) => setTags(event.target.value)}
                    />
                </p>
                <div style={{ display: "flex", gap: 12 }}>
                    <button
                        className="action-button"
                        type="submit"
                        disabled={saving}
                        style={{ opacity: saving ? 0.6 : 1 }}
                    >
                        {saving ? "Saving..." : "Save recipe"}
                    </button>
                    {recipe && (
                        <button
                            type="button"
                            disabled={saving}
                            onClick={handleDelete}
                            style={{ padding: "8px 14px", background: "#c62828", border: "1px solid #c62828", borderRadius: 4, color: "#fff", cursor: "pointer", opacity: saving ? 0.6 : 1 }}
                        >
                            Delete recipe
                        </button>
                    )}
                </div>
            </form>
        </Layout>
    );
}
