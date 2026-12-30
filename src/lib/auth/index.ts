export {
  getSession,
  sessionOptions,
  recordUserSignIn,
  SESSION_COOKIE_NAME,
  type SessionData,
  type UserRole,
} from "./session";
export { hashPassword, verifyPassword } from "./password";
export {
  registerSchema,
  loginSchema,
  adminLoginSchema,
  resetPasswordSchema,
  passwordSchema,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  type RegisterInput,
  type LoginInput,
  type AdminLoginInput,
  type ResetPasswordInput,
} from "./schemas";
export {
  createUser,
  findUserByEmail,
  authenticate,
  requireUser,
  sessionCredentialsCurrent,
  type CreateUserInput,
} from "./user";
export {
  verifyAdminCredentials,
  requireAdmin,
  type AdminAuthOptions,
  type AdminPrincipal,
} from "./admin";
export { authenticateAdmin } from "../admin/identity";
export {
  issuePasswordResetToken,
  hasWorkingPasswordResetLink,
  withdrawPasswordResetToken,
  RESET_LINK_MIN_LIFE_MS,
  consumePasswordResetToken,
  issueEmailVerificationToken,
  consumeEmailVerificationToken,
  verifyEmailCode,
  liveVerificationKind,
  pruneExpiredTokens,
  verifyCurrentPassword,
  type IssuedToken,
  type IssuedEmailVerification,
  type ConsumePasswordResetResult,
  type ConsumeEmailVerificationResult,
  type VerifyEmailCodeResult,
  type BeforeCodeTry,
} from "./tokens";
