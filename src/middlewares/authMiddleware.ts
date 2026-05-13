import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import prisma from "../prismaClient";
import { t } from "../utils/translator";

function hashSessionToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export interface AuthRequest extends Request {
  user?: {
    id: string;
    username: string;
    email: string;
    fullName: string | null;
    preferredLanguage: string;
  };
  sessionId?: string;
}

export async function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        message: t(req, "AUTH_HEADER_REQUIRED"),
      });
    }

    const parts = authHeader.split(" ");

    if (parts.length !== 2 || parts[0] !== "Bearer") {
      return res.status(401).json({
        message: t(req, "AUTH_INVALID_FORMAT"),
      });
    }

    const token = parts[1];

    if (!token) {
      return res.status(401).json({
        message: t(req, "AUTH_TOKEN_REQUIRED"),
      });
    }

    const sessionTokenHash = hashSessionToken(token);

    const session = await prisma.loginSession.findFirst({
      where: {
        sessionTokenHash,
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
      include: {
        user: true,
      },
    });

    if (!session) {
      return res.status(401).json({
        message: t(req, "AUTH_TOKEN_INVALID_OR_EXPIRED"),
      });
    }

    if (!session.user.isActive) {
      return res.status(403).json({
        message: t(req, "USER_INACTIVE"),
      });
    }

    await prisma.loginSession.update({
      where: {
        id: session.id,
      },
      data: {
        lastActiveAt: new Date(),
      },
    });

    req.user = {
      id: session.user.id,
      username: session.user.username,
      email: session.user.email,
      fullName: session.user.fullName,
      preferredLanguage: session.user.preferredLanguage,
    };

    req.sessionId = session.id;

    next();
  } catch (error: any) {
    return res.status(500).json({
      message: error.message,
    });
  }
}
