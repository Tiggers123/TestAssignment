import { Response } from "express";
import { TransactionType } from "../../generated/prisma";
import prisma from "../prismaClient";
import { AuthRequest } from "../middlewares/authMiddleware";
import { summaryQuerySchema } from "../validators/summaryValidator";
import { t } from "../utils/translator";

function getDateRange(value: any) {
  if (value.period === "daily") {
    const date = value.date ? new Date(value.date) : new Date();

    const startDate = new Date(date);
    startDate.setHours(0, 0, 0, 0);

    const endDate = new Date(date);
    endDate.setHours(23, 59, 59, 999);

    return { startDate, endDate };
  }

  if (value.period === "monthly") {
    const year = Number(value.year);
    const month = Number(value.month);

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 1);

    return { startDate, endDate };
  }

  if (value.period === "yearly") {
    const year = Number(value.year);

    const startDate = new Date(year, 0, 1);
    const endDate = new Date(year + 1, 0, 1);

    return { startDate, endDate };
  }

  if (value.period === "range") {
    const startDate = new Date(value.startDate);
    const endDate = new Date(value.endDate);

    endDate.setHours(23, 59, 59, 999);

    return { startDate, endDate };
  }

  return null;
}

const SummaryController = {
  summary: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error, value } = summaryQuerySchema.validate(req.query);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      if (value.period === "monthly" && (!value.month || !value.year)) {
        return res.status(400).json({
          message: t(req, "MONTH_YEAR_REQUIRED"),
        });
      }

      if (value.period === "yearly" && !value.year) {
        return res.status(400).json({
          message: t(req, "YEAR_REQUIRED"),
        });
      }

      if (value.period === "range" && (!value.startDate || !value.endDate)) {
        return res.status(400).json({
          message: t(req, "START_END_DATE_REQUIRED"),
        });
      }

      const dateRange = getDateRange(value);

      if (!dateRange) {
        return res.status(400).json({
          message: t(req, "INVALID_PERIOD"),
        });
      }

      const baseWhere: any = {
        userId,
        transactionDate: {
          gte: dateRange.startDate,
          lt: dateRange.endDate,
        },
      };

      if (value.accountId) {
        baseWhere.accountId = value.accountId;
      }

      if (value.categoryId) {
        baseWhere.categoryId = value.categoryId;
      }

      const [incomeResult, expenseResult, transactionCount] = await Promise.all(
        [
          prisma.transaction.aggregate({
            where: {
              ...baseWhere,
              type: TransactionType.INCOME,
            },
            _sum: {
              amount: true,
            },
          }),

          prisma.transaction.aggregate({
            where: {
              ...baseWhere,
              type: TransactionType.EXPENSE,
            },
            _sum: {
              amount: true,
            },
          }),

          prisma.transaction.count({
            where: baseWhere,
          }),
        ],
      );

      const totalIncome = incomeResult._sum.amount ?? 0;
      const totalExpense = expenseResult._sum.amount ?? 0;
      const balance = totalIncome - totalExpense;

      return res.json({
        period: value.period,
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        totalIncome,
        totalExpense,
        balance,
        transactionCount,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default SummaryController;
