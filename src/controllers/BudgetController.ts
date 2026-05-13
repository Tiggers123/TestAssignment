import { Response } from "express";
import { TransactionType } from "../../generated/prisma";
import prisma from "../prismaClient";
import { AuthRequest } from "../middlewares/authMiddleware";
import {
  upsertMonthlyBudgetSchema,
  dailyAllowanceQuerySchema,
} from "../validators/budgetValidator";
import { t } from "../utils/translator";

function getMonthRange(year: number, month: number) {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 1);

  return { startDate, endDate };
}

function getRemainingDaysInMonth(year: number, month: number) {
  const today = new Date();

  const isCurrentMonth =
    today.getFullYear() === year && today.getMonth() + 1 === month;

  const lastDayOfMonth = new Date(year, month, 0).getDate();

  if (!isCurrentMonth) {
    return lastDayOfMonth;
  }

  const todayDate = today.getDate();
  const remainingDays = lastDayOfMonth - todayDate + 1;

  return remainingDays > 0 ? remainingDays : 1;
}

const BudgetController = {
  upsertMonthlyBudget: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error, value } = upsertMonthlyBudgetSchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const budget = await prisma.monthlyBudget.upsert({
        where: {
          userId_month_year: {
            userId,
            month: value.month,
            year: value.year,
          },
        },
        update: {
          amount: value.amount,
        },
        create: {
          userId,
          month: value.month,
          year: value.year,
          amount: value.amount,
        },
      });

      return res.json({
        message: t(req, "MONTHLY_BUDGET_SAVED"),
        budget,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  listMonthlyBudgets: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const budgets = await prisma.monthlyBudget.findMany({
        where: {
          userId,
        },
        orderBy: [
          {
            year: "desc",
          },
          {
            month: "desc",
          },
        ],
      });

      return res.json({
        budgets,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  dailyAllowance: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error, value } = dailyAllowanceQuerySchema.validate(req.query);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const month = Number(value.month);
      const year = Number(value.year);
      const mode = value.mode;

      const { startDate, endDate } = getMonthRange(year, month);
      const remainingDays = getRemainingDaysInMonth(year, month);

      const [incomeResult, expenseResult, monthlyBudget] = await Promise.all([
        prisma.transaction.aggregate({
          where: {
            userId,
            type: TransactionType.INCOME,
            transactionDate: {
              gte: startDate,
              lt: endDate,
            },
          },
          _sum: {
            amount: true,
          },
        }),

        prisma.transaction.aggregate({
          where: {
            userId,
            type: TransactionType.EXPENSE,
            transactionDate: {
              gte: startDate,
              lt: endDate,
            },
          },
          _sum: {
            amount: true,
          },
        }),

        prisma.monthlyBudget.findUnique({
          where: {
            userId_month_year: {
              userId,
              month,
              year,
            },
          },
        }),
      ]);

      const totalIncome = incomeResult._sum.amount ?? 0;
      const totalExpense = expenseResult._sum.amount ?? 0;

      let remainingAmount = 0;
      let budgetAmount: number | null = null;

      if (mode === "budget") {
        if (!monthlyBudget) {
          return res.status(404).json({
            message: t(req, "MONTHLY_BUDGET_NOT_FOUND"),
          });
        }

        budgetAmount = monthlyBudget.amount;
        remainingAmount = budgetAmount - totalExpense;
      } else {
        remainingAmount = totalIncome - totalExpense;
      }

      const dailyAllowance = remainingAmount / remainingDays;

      return res.json({
        month,
        year,
        mode,
        totalIncome,
        totalExpense,
        budgetAmount,
        remainingAmount,
        remainingDays,
        dailyAllowance,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default BudgetController;
