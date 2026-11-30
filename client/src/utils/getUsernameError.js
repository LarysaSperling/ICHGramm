// Same rules as src/validators/userRules.js on the server. Checked here
// too, so a typo does not use up the register rate limit (REVIEW M-11).
const getUsernameError = (username) => {
  if (username.length < 3 || username.length > 30) {
    return "Username must be between 3 and 30 characters";
  }

  if (!/^[a-zA-Z0-9._]+$/.test(username)) {
    return "Username can only contain letters (a-z), numbers, dots and underscores";
  }

  return null;
};

export default getUsernameError;
