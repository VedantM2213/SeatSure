// Save the token and user after logging in
export function saveAuth(token, user) {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
}

// Read the saved token (or null if not logged in)
export function getToken() {
  return localStorage.getItem("token");
}

// Read the saved user (or null if not logged in)
export function getUser() {
  const savedUser = localStorage.getItem("user");
  return savedUser ? JSON.parse(savedUser) : null;
}

// Log out: remove everything we saved
export function clearAuth() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}