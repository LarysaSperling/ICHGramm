import jwt from "jsonwebtoken";

const DEFAULT_EXPIRES_IN = "7d";

// A whole number with a unit, e.g. "7d", "12h". Without a unit
// jsonwebtoken reads a string as milliseconds ("604800" is 10 minutes),
// so it is not allowed.
const EXPIRES_IN_PATTERN = /^[1-9]\d*[smhd]$/;

const getExpiresIn = () =>
  process.env.JWT_EXPIRES_IN?.trim() || DEFAULT_EXPIRES_IN;

// Called at startup: a wrong value would otherwise break every login.
export const checkJwtConfig = () => {
  const expiresIn = getExpiresIn();

  if (!EXPIRES_IN_PATTERN.test(expiresIn)) {
    throw new Error(
      `JWT_EXPIRES_IN "${expiresIn}" is invalid. Use a number with a unit (s, m, h, d), e.g. "7d"`,
    );
  }
};

const generateToken = (userId) => {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    {
      expiresIn: getExpiresIn(),
    }
  );
};

export default generateToken;