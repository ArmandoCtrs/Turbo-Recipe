import { useAuth } from "../auth/useAuth";
import { useLocation, useNavigate } from "react-router";
import { AppHeader } from "../components/AppHeader";
import { Link } from "react-router";
import { useState } from "react";
import { Navigate } from "react-router";

const fieldStyle = {
    display: "block",
    boxSizing: "border-box",
    marginTop: 4,
    marginBottom: 16,
    padding: "8px 10px",
    border: "1px solid #ccc",
    borderRadius: 4,
    font: "inherit",
    fontWeight: "normal",
};
const labelStyle = { display: "block", margin: 0, fontWeight: 600, fontSize: 14 };

export function Login() {
    const auth = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    // if we got redirected here, it stashed the original destination
    // this way we can send the user back to where they were trying to go after login
    const redirectTo = location.state?.from?.pathname || "/";

    const [loginError, setLoginError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    async function onSubmit(event) {
        event.preventDefault();
        if (isSubmitting) return;

        // Clear any previous error
        setLoginError("");
        setIsSubmitting(true);

        const formData = new FormData(event.currentTarget);

        const username = formData.get("username");
        const password = formData.get("password");

        try {
            await auth.login(username, password);

            navigate(redirectTo, { replace: true });
        } catch (error) {
            console.error("Login failed:", error);

            setLoginError(error.message || "Invalid username or password.");
        } finally {
            setIsSubmitting(false);
        }
    }

    //To-do: redirect if already logged in, or show a message that they are already logged in
    if (auth.isAuthenticated) {
        return <Navigate to="/" replace />;
    }

    return (
        <div id="container">
            <AppHeader />
            <form
                onSubmit={onSubmit}
                style={{
                    width: "100%",
                    margin: "0 auto",
                    minHeight: 0,
                    overflowY: "auto",
                    paddingRight: "16px",
                }}
            >
                <h1 style={{ margin: "0 auto 16px" }}>Login</h1>
                <p style={{ marginTop: 0 }}>Please enter your username and password to login.</p>
                <hr style={{ margin: "16px 0" }} />
                <label htmlFor="username" style={labelStyle}>Username</label>
                <input style={fieldStyle} type="text" placeholder="Enter Username" name="username" required />

                <label htmlFor="password" style={labelStyle}>Password</label>
                <input style={fieldStyle} type="password" placeholder="Enter Password" name="password" required />

                <label style={{ display: "block", marginBottom: 16, fontSize: 14 }}>
                    <input
                        type="checkbox"
                        defaultChecked={true}
                        name="remember"
                    />{" "}
                    Remember me
                </label>

                <label style={{ display: "flex", gap: 12, marginBottom: 16 }}>
                    <button className="action-button" type="submit">Login</button>
                    <button 
                        className="action-button" 
                        type="reset"
                        onClick={() => setLoginError("")}
                    >
                        Cancel
                    </button>
                </label>

                {loginError && (
                    <p
                        role="alert"
                        style={{ margin: "0 0 16px", padding: "8px 12px", background: "#fdecea", color: "#b71c1c", border: "1px solid #f5c6cb", borderRadius: 4 }}
                    >
                        {loginError}
                    </p>
                )}
                <br />
                <Link to="/register">Need to register?</Link>
            </form>
        </div>
    );
}