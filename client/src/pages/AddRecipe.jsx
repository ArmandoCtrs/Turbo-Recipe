import { useState } from "react";
import { useParams } from "react-router";
import { Layout } from "../components/Layout";

const label = { display: "block", marginBottom: "1.25rem" };

const sampleRecipe = {
    title: "Weeknight Chili",
    ingredients: "Beans\nTomatoes\nOnion",
    instructions: "Chop the onion\nSimmer for 30 minutes",
};

export function AddRecipe() {
    const { id } = useParams();
    const navigate = useNavigate();
    const isEditing = Boolean(id);
    
    const [title, setTitle] = useState(isEditing ? sampleRecipe.title : "");
    const [ingredients, setIngredients] = useState(isEditing ? sampleRecipe.ingredients : "");
    const [instructions, setInstructions] = useState(isEditing ? sampleRecipe.instructions : "");

    const handleSubmit = (e) => {
        e.preventDefault();
         if (isEditing) {
            console.log("Update recipe", { id, title, ingredients, instructions });
        } else {
            console.log("Create recipe", { title, ingredients, instructions });
        }
    };

      const handleDelete = () => {
        if (!window.confirm("Delete this recipe? This cannot be undone.")) {
            return;
        }
        console.log("Delete recipe", { id });
        // TODO: send the delete request to your API, then go back to the list
        navigate("/recipes");
    };

    return (
        <Layout>
            <h1>{isEditing ? "Edit Recipe" : "Add Recipe"}</h1>
            <form onSubmit={handleSubmit}>
                 <label style={label}>
                    Title
                    <br />
                    <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                    />
                </label>
                <label style={label}>
                    Ingredients
                    <br />
                    <textarea
                        value={ingredients}
                        onChange={(e) => setIngredients(e.target.value)}
                    />
                </label>
                <label style={label}>
                    Instructions
                    <br />
                    <textarea
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                    />
                </label>
                <button type="submit">
                    {isEditing ? "Save changes" : "Save recipe"}
                </button>
                  {isEditing && (
                    <button
                        type="button"
                        onClick={handleDelete}
                        style={{ marginLeft: "0.75rem" }}
                    >
                        Delete recipe
                    </button>
                )}
            </form>
        </Layout>
    );
}
