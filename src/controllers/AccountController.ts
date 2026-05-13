import { Response } from "express";
import prisma from "../prismaClient";
import { AuthRequest } from "../middlewares/authMiddleware";
import {
  createAccountSchema,
  updateAccountSchema,
} from "../validators/accountValidator";
import { idParamSchema } from "../validators/paramValidator";
import { t } from "../utils/translator";

const AccountController = {
  create: async (req: AuthRequest, res: Response) => {
    try {
      const { error, value } = createAccountSchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const account = await prisma.account.create({
        data: {
          userId,
          name: value.name,
          description: value.description,
          balance: value.balance ?? 0,
        },
      });

      return res.status(201).json({
        message: t(req, "ACCOUNT_CREATED"),
        account,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  list: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const accounts = await prisma.account.findMany({
        where: {
          userId,
          deletedAt: null,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      return res.json({
        accounts,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  detail: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error: paramsError, value: paramsValue } = idParamSchema.validate(
        req.params,
      );

      if (paramsError) {
        return res.status(400).json({
          message: paramsError.details[0]?.message,
        });
      }

      const id = paramsValue.id;

      const account = await prisma.account.findFirst({
        where: {
          id,
          userId,
          deletedAt: null,
        },
      });

      if (!account) {
        return res.status(404).json({
          message: t(req, "ACCOUNT_NOT_FOUND"),
        });
      }

      return res.json({
        account,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  update: async (req: AuthRequest, res: Response) => {
    try {
      const { error, value } = updateAccountSchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error: paramsError, value: paramsValue } = idParamSchema.validate(
        req.params,
      );

      if (paramsError) {
        return res.status(400).json({
          message: paramsError.details[0]?.message,
        });
      }

      const id = paramsValue.id;

      const account = await prisma.account.findFirst({
        where: {
          id,
          userId,
          deletedAt: null,
        },
      });

      if (!account) {
        return res.status(404).json({
          message: t(req, "ACCOUNT_NOT_FOUND"),
        });
      }

      const updatedAccount = await prisma.account.update({
        where: {
          id,
        },
        data: {
          name: value.name,
          description: value.description,
          balance: value.balance,
        },
      });

      return res.json({
        message: t(req, "ACCOUNT_UPDATED"),
        account: updatedAccount,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  delete: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error: paramsError, value: paramsValue } = idParamSchema.validate(
        req.params,
      );

      if (paramsError) {
        return res.status(400).json({
          message: paramsError.details[0]?.message,
        });
      }

      const id = paramsValue.id;

      const account = await prisma.account.findFirst({
        where: {
          id,
          userId,
          deletedAt: null,
        },
      });

      if (!account) {
        return res.status(404).json({
          message: t(req, "ACCOUNT_NOT_FOUND"),
        });
      }

      await prisma.account.update({
        where: {
          id,
        },
        data: {
          isActive: false,
          deletedAt: new Date(),
        },
      });

      return res.json({
        message: t(req, "ACCOUNT_DELETED"),
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default AccountController;
