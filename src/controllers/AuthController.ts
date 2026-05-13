import bcrypt from "bcrypt";
import crypto from "crypto";
import { Request, Response } from "express";
import prisma from "../prismaClient";
import { registerSchema, loginSchema } from "../validators/authValidator";
import { AuthRequest } from "../middlewares/authMiddleware";
import { t } from "../utils/translator";

function hashSessionToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

const AuthController = {
  register: async (req: Request, res: Response) => {
    try {
      const { error, value } = registerSchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const { username, email, password, fullName, preferredLanguage } = value;

      const existingUser = await prisma.user.findFirst({
        where: {
          OR: [{ username }, { email }],
        },
      });

      if (existingUser) {
        return res.status(400).json({
          message: t(req, "USERNAME_OR_EMAIL_EXISTS"),
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);

      const user = await prisma.user.create({
        data: {
          username,
          email,
          passwordHash,
          fullName,
          preferredLanguage: preferredLanguage || "th",
        },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          preferredLanguage: true,
          isActive: true,
          createdAt: true,
        },
      });

      return res.status(201).json({
        message: t(req, "REGISTER_SUCCESS"),
        user,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  login: async (req: Request, res: Response) => {
    try {
      const { error, value } = loginSchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const { email, password } = value;
      const deviceName =
        typeof value.deviceName === "string" && value.deviceName.trim()
          ? value.deviceName.trim()
          : null;

      const user = await prisma.user.findUnique({
        where: {
          email,
        },
      });

      if (!user) {
        return res.status(401).json({
          message: t(req, "INVALID_EMAIL_OR_PASSWORD"),
        });
      }

      if (!user.isActive) {
        return res.status(403).json({
          message: t(req, "USER_INACTIVE"),
        });
      }

      const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

      if (!isPasswordValid) {
        return res.status(401).json({
          message: t(req, "INVALID_EMAIL_OR_PASSWORD"),
        });
      }

      const sessionToken = crypto.randomBytes(32).toString("hex");
      const sessionTokenHash = hashSessionToken(sessionToken);

      const expiredAt = new Date();
      expiredAt.setDate(expiredAt.getDate() + 7);

      await prisma.loginSession.create({
        data: {
          userId: user.id,
          sessionTokenHash,
          deviceName,
          userAgent: req.headers["user-agent"] ?? null,
          ipAddress: req.ip ?? null,
          isActive: true,
          expiredAt,
        },
      });

      return res.json({
        message: t(req, "LOGIN_SUCCESS"),
        token: sessionToken,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          preferredLanguage: user.preferredLanguage,
        },
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  me: async (req: AuthRequest, res: Response) => {
    try {
      return res.json({
        user: req.user,
        sessionId: req.sessionId,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  sessions: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const sessions = await prisma.loginSession.findMany({
        where: {
          userId,
          isActive: true,
          OR: [
            {
              expiredAt: null,
            },
            {
              expiredAt: {
                gt: new Date(),
              },
            },
          ],
        },
        select: {
          id: true,
          deviceName: true,
          ipAddress: true,
          userAgent: true,
          isActive: true,
          createdAt: true,
          lastActiveAt: true,
          expiredAt: true,
        },
        orderBy: {
          lastActiveAt: "desc",
        },
      });

      return res.json({
        sessions,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  logout: async (req: AuthRequest, res: Response) => {
    try {
      const sessionId = req.sessionId;

      if (!sessionId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      await prisma.loginSession.update({
        where: {
          id: sessionId,
        },
        data: {
          isActive: false,
        },
      });

      return res.json({
        message: t(req, "LOGOUT_SUCCESS"),
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  logoutAll: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      await prisma.loginSession.updateMany({
        where: {
          userId,
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });

      return res.json({
        message: t(req, "LOGOUT_ALL_SUCCESS"),
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default AuthController;
