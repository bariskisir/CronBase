import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock } from "lucide-react";
import { errorMessage } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { Button, Field, IconButton, TextInput } from "../ui";
import { AuthLayout } from "./AuthLayout";
import "./AuthForm.scss";

export function LoginView() {
  const { login } = useAuth();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password) return;

    setSubmitting(true);
    setError(null);
    try {
      await login(password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Sign in to CronBase" subtitle="Enter your instance password to manage scheduled scripts.">
      <form className="auth-form" onSubmit={(event) => void handleSubmit(event)}>
        <Field label="Password" htmlFor="login-password">
          <TextInput
            id="login-password"
            inputSize="lg"
            type={showPassword ? "text" : "password"}
            placeholder="Enter password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            leadingIcon={<Lock size={15} />}
            invalid={error !== null}
            trailing={
              <IconButton
                size="sm"
                label={showPassword ? "Hide password" : "Show password"}
                icon={showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                onClick={() => setShowPassword((current) => !current)}
              />
            }
            autoFocus
            required
          />
        </Field>

        {error && (
          <p className="auth-form__error" role="alert">
            <AlertCircle size={14} aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          loading={submitting}
          disabled={!password}
          trailingIcon={!submitting && <ArrowRight size={15} />}
        >
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}
