import { Response } from "express";
import { TransactionType } from "../../generated/prisma";
import prisma from "../prismaClient";
import { AuthRequest } from "../middlewares/authMiddleware";
import { censorBadWords } from "../utils/censorBadWords";
import {
  createTransactionSchema,
  updateTransactionSchema,
  listTransactionQuerySchema,
} from "../validators/transactionValidator";
import { idParamSchema } from "../validators/paramValidator";
import { t } from "../utils/translator";

function getBalanceChange(type: TransactionType, amount: number) {
  if (type === TransactionType.INCOME) {
    return amount;
  }

  return -amount;
}

const TransactionController = {
  create: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error, value } = createTransactionSchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const account = await prisma.account.findFirst({
        where: {
          id: value.accountId,
          userId,
          deletedAt: null,
        },
      });

      if (!account) {
        return res.status(404).json({
          message: t(req, "ACCOUNT_NOT_FOUND"),
        });
      }

      const category = await prisma.category.findFirst({
        where: {
          id: value.categoryId,
          userId,
          deletedAt: null,
        },
      });

      if (!category) {
        return res.status(404).json({
          message: t(req, "CATEGORY_NOT_FOUND"),
        });
      }

      if (category.type !== value.type) {
        return res.status(400).json({
          message: t(req, "CATEGORY_TYPE_NOT_MATCH"),
        });
      }

      const transactionType =
        value.type === "INCOME"
          ? TransactionType.INCOME
          : TransactionType.EXPENSE;

      const note = censorBadWords(value.note) ?? null;
      const balanceChange = getBalanceChange(transactionType, value.amount);

      const transaction = await prisma.$transaction(async (tx) => {
        const createdTransaction = await tx.transaction.create({
          data: {
            userId,
            accountId: value.accountId,
            categoryId: value.categoryId,
            amount: value.amount,
            type: transactionType,
            transactionDate: new Date(value.transactionDate),
            note,
          },
          include: {
            account: true,
            category: true,
            slip: true,
          },
        });

        await tx.account.update({
          where: {
            id: value.accountId,
          },
          data: {
            balance: {
              increment: balanceChange,
            },
          },
        });

        return createdTransaction;
      });

      return res.status(201).json({
        message: t(req, "TRANSACTION_CREATED"),
        transaction,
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

      const { error, value } = listTransactionQuerySchema.validate(req.query);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const page = Number(value.page) || 1;
      const limit = Number(value.limit) || 10;
      const skip = (page - 1) * limit;

      const where: any = {
        userId,
      };

      if (value.type) {
        where.type =
          value.type === "INCOME"
            ? TransactionType.INCOME
            : TransactionType.EXPENSE;
      }

      if (value.accountId) {
        where.accountId = value.accountId;
      }

      if (value.categoryId) {
        where.categoryId = value.categoryId;
      }

      if (value.month && value.year) {
        const startDate = new Date(value.year, value.month - 1, 1);
        const endDate = new Date(value.year, value.month, 1);

        where.transactionDate = {
          gte: startDate,
          lt: endDate,
        };
      }

      if (value.startDate && value.endDate) {
        where.transactionDate = {
          gte: new Date(value.startDate),
          lte: new Date(value.endDate),
        };
      }

      const [transactions, total] = await Promise.all([
        prisma.transaction.findMany({
          where,
          include: {
            account: true,
            category: true,
            slip: true,
          },
          orderBy: {
            transactionDate: "desc",
          },
          skip,
          take: limit,
        }),
        prisma.transaction.count({
          where,
        }),
      ]);

      return res.json({
        transactions,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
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

      const transaction = await prisma.transaction.findFirst({
        where: {
          id,
          userId,
        },
        include: {
          account: true,
          category: true,
          slip: true,
        },
      });

      if (!transaction) {
        return res.status(404).json({
          message: t(req, "TRANSACTION_NOT_FOUND"),
        });
      }

      return res.json({
        transaction,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  update: async (req: AuthRequest, res: Response) => {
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

      const { error, value } = updateTransactionSchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const transaction = await prisma.transaction.findFirst({
        where: {
          id,
          userId,
        },
      });

      if (!transaction) {
        return res.status(404).json({
          message: t(req, "TRANSACTION_NOT_FOUND"),
        });
      }

      const nextAccountId = value.accountId ?? transaction.accountId;
      const nextCategoryId = value.categoryId ?? transaction.categoryId;
      const nextAmount = value.amount ?? transaction.amount;

      const nextType =
        value.type !== undefined
          ? value.type === "INCOME"
            ? TransactionType.INCOME
            : TransactionType.EXPENSE
          : transaction.type;

      if (value.accountId) {
        const account = await prisma.account.findFirst({
          where: {
            id: value.accountId,
            userId,
            deletedAt: null,
          },
        });

        if (!account) {
          return res.status(404).json({
            message: t(req, "ACCOUNT_NOT_FOUND"),
          });
        }
      }

      if (value.categoryId || value.type) {
        const category = await prisma.category.findFirst({
          where: {
            id: nextCategoryId,
            userId,
            deletedAt: null,
          },
        });

        if (!category) {
          return res.status(404).json({
            message: t(req, "CATEGORY_NOT_FOUND"),
          });
        }

        if (category.type !== nextType) {
          return res.status(400).json({
            message: t(req, "CATEGORY_TYPE_NOT_MATCH"),
          });
        }
      }

      const data: any = {};

      if (value.accountId !== undefined) {
        data.accountId = value.accountId;
      }

      if (value.categoryId !== undefined) {
        data.categoryId = value.categoryId;
      }

      if (value.amount !== undefined) {
        data.amount = value.amount;
      }

      if (value.type !== undefined) {
        data.type =
          value.type === "INCOME"
            ? TransactionType.INCOME
            : TransactionType.EXPENSE;
      }

      if (value.transactionDate !== undefined) {
        data.transactionDate = new Date(value.transactionDate);
      }

      if (value.note !== undefined) {
        data.note = censorBadWords(value.note) ?? null;
      }

      const updatedTransaction = await prisma.$transaction(async (tx) => {
        const oldBalanceChange = getBalanceChange(
          transaction.type,
          transaction.amount,
        );

        await tx.account.update({
          where: {
            id: transaction.accountId,
          },
          data: {
            balance: {
              increment: -oldBalanceChange,
            },
          },
        });

        const newBalanceChange = getBalanceChange(nextType, nextAmount);

        await tx.account.update({
          where: {
            id: nextAccountId,
          },
          data: {
            balance: {
              increment: newBalanceChange,
            },
          },
        });

        const updated = await tx.transaction.update({
          where: {
            id,
          },
          data,
          include: {
            account: true,
            category: true,
            slip: true,
          },
        });

        return updated;
      });

      return res.json({
        message: t(req, "TRANSACTION_UPDATED"),
        transaction: updatedTransaction,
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

      const transaction = await prisma.transaction.findFirst({
        where: {
          id,
          userId,
        },
      });

      if (!transaction) {
        return res.status(404).json({
          message: t(req, "TRANSACTION_NOT_FOUND"),
        });
      }

      await prisma.$transaction(async (tx) => {
        const oldBalanceChange = getBalanceChange(
          transaction.type,
          transaction.amount,
        );

        await tx.account.update({
          where: {
            id: transaction.accountId,
          },
          data: {
            balance: {
              increment: -oldBalanceChange,
            },
          },
        });

        await tx.transaction.delete({
          where: {
            id,
          },
        });
      });

      return res.json({
        message: t(req, "TRANSACTION_DELETED"),
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default TransactionController;
