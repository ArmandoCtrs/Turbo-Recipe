import { useAuth } from "../auth/useAuth";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { AppHeader } from "../components/AppHeader";
import { Link, Navigate } from "react-router";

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

export function Register() {
    // this page is a SAMPLE to test the registration flow
    const auth = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [registrationError, setRegistrationError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    // if we got redirected here, it stashed the original destination
    // this way we can send the user back to where they were trying to go after login
    const redirectTo = location.state?.from?.pathname || "/";

    async function onSubmit(event) {
        event.preventDefault();
        if (isSubmitting) return;
        setRegistrationError("");
        const formData = new FormData(event.currentTarget);

        const username = formData.get("username");
        const email = formData.get("email");
        const password = formData.get("password");
        const passwordRepeat = formData.get("password-repeat");
        const firstName = formData.get("firstName");
        const lastName = formData.get("lastName");

        if (password !== passwordRepeat) {
            setRegistrationError("Passwords do not match.");
            return;
        }

        setIsSubmitting(true);
        try {
            await auth.register({
                username,
                email,
                password,
                firstName,
                lastName
            });

            navigate(redirectTo, { replace: true });
        } catch (error) {
            console.error("Registration failed:", error);
            setRegistrationError(error.message || "Unable to register.");
        } finally {
            setIsSubmitting(false);
        }
    };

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
                <div>
                    <h1 style={{ margin: "0 auto 16px" }}>Sign Up</h1>
                    <p style={{ marginTop: 0 }}>Please fill in this form to create an account.</p>
                    <hr style={{ margin: "16px 0" }} />
                    <label htmlFor="username" style={labelStyle}>Username</label>
                    <input style={fieldStyle} type="text" placeholder="Enter Username" name="username" required />

                    <label htmlFor="firstName" style={labelStyle}>First name</label>
                    <input style={fieldStyle} type="text" placeholder="Enter First Name" name="firstName" required />

                    <label htmlFor="lastName" style={labelStyle}>Last name</label>
                    <input style={fieldStyle} type="text" placeholder="Enter Last Name" name="lastName" required />

                    <label htmlFor="email" style={labelStyle}>Email</label>
                    <input style={fieldStyle} type="email" placeholder="Enter Email" name="email" required />

                    <label htmlFor="password" style={labelStyle}>Password</label>
                    <input style={fieldStyle} type="password" placeholder="Enter Password" name="password" required />

                    <label htmlFor="password-repeat" style={labelStyle}>Repeat Password</label>
                    <input style={fieldStyle} type="password" placeholder="Repeat Password" name="password-repeat" required />

                    <label style={{ display: "block", marginBottom: 16, fontSize: 14 }}>
                        <input
                            type="checkbox"
                            defaultChecked={true}
                            name="remember"
                        />{" "}
                        Remember me
                    </label>

                    <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
                        <button className="action-button" type="submit">Sign Up</button>
                        <button 
                            className="action-button" 
                            type="reset"
                            onClick={() => setLoginError("")}
                        >
                            Cancel
                        </button>
                    </div>

                    {registrationError && (
                        <p
                            role="alert"
                            style={{ margin: "0 0 16px", padding: "8px 12px", background: "#fdecea", color: "#b71c1c", border: "1px solid #f5c6cb", borderRadius: 4 }}
                        >
                            {registrationError}
                        </p>
                    )}
                    <br />
                    <Link to="/login">Already have an account? Login here</Link>
                </div>
            </form>
        </div>
    );
}