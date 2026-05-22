// NEXORA-FIX: BUG-1 — user-friendly Firebase Auth error messages
export function getAuthErrorMessage(code: string): string {
  const messages: Record<string, string> = {
    "auth/invalid-credential":
      "The email or password you entered is incorrect. Please check and try again.",
    "auth/user-not-found":
      "No account found with this email. Please sign up to create a new account.",
    "auth/wrong-password":
      'Incorrect password. Please try again or use "Forgot Password" to reset it.',
    "auth/email-already-in-use":
      "An account with this email already exists. Please log in instead.",
    "auth/weak-password":
      "Your password must be at least 6 characters. Please choose a stronger password.",
    "auth/invalid-email":
      "This doesn't look like a valid email address. Please check and try again.",
    "auth/too-many-requests":
      "Too many failed attempts. Your account has been temporarily locked. Please try again in a few minutes.",
    "auth/network-request-failed":
      "Unable to connect. Please check your internet connection and try again.",
    "auth/popup-closed-by-user": "Sign-in was cancelled. Please try again.",
    "auth/account-exists-with-different-credential":
      "An account already exists with this email using a different sign-in method. Try logging in with Google or email/password.",
    "auth/requires-recent-login":
      "For security, please log out and log back in before making this change.",
    "auth/user-disabled": "This account has been disabled. Please contact support.",
  };
  return (
    messages[code] ??
    "Something went wrong. Please try again. If this continues, contact support."
  );
}
