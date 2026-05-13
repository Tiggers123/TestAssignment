import { Response } from "express";
import { Parser } from "json2csv";
import prisma from "../prismaClient";
import { AuthRequest } from "../middlewares/authMiddleware";
import {
  TransactionType,
  ImportExportType,
  FileFormat,
} from "../../generated/prisma";
import { t } from "../utils/translator";
import ExcelJS from "exceljs";
import { summaryQuerySchema } from "../validators/summaryValidator";

function getSummaryDateRange(value: any) {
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

async function buildSummary(userId: string, value: any) {
  if (value.period === "monthly" && (!value.month || !value.year)) {
    return { errorKey: "MONTH_YEAR_REQUIRED" as const };
  }

  if (value.period === "yearly" && !value.year) {
    return { errorKey: "YEAR_REQUIRED" as const };
  }

  if (value.period === "range" && (!value.startDate || !value.endDate)) {
    return { errorKey: "START_END_DATE_REQUIRED" as const };
  }

  const dateRange = getSummaryDateRange(value);

  if (!dateRange) {
    return { errorKey: "INVALID_PERIOD" as const };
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

  const [incomeResult, expenseResult, transactionCount] = await Promise.all([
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
  ]);

  const totalIncome = incomeResult._sum.amount ?? 0;
  const totalExpense = expenseResult._sum.amount ?? 0;
  const balance = totalIncome - totalExpense;

  return {
    summary: {
      period: value.period,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      totalIncome,
      totalExpense,
      balance,
      transactionCount,
      accountId: value.accountId ?? null,
      categoryId: value.categoryId ?? null,
    },
  };
}

const SummaryExportController = {
  exportSummaryJson: async (req: AuthRequest, res: Response) => {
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

      const result = await buildSummary(userId, value);
      if ("errorKey" in result) {
        return res.status(400).json({
          message: t(req, result.errorKey),
        });
      }

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.EXPORT,
          format: FileFormat.JSON,
          status: "SUCCESS",
          message: t(req, "EXPORT_SUMMARY_JSON_SUCCESS"),
        },
      });

      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="summary.json"',
      );

      return res.json({
        summary: result.summary,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  exportSummaryCsv: async (req: AuthRequest, res: Response) => {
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

      const result = await buildSummary(userId, value);
      if ("errorKey" in result) {
        return res.status(400).json({
          message: t(req, result.errorKey),
        });
      }

      const csvRow = {
        period: result.summary.period,
        startDate: result.summary.startDate.toISOString(),
        endDate: result.summary.endDate.toISOString(),
        totalIncome: result.summary.totalIncome,
        totalExpense: result.summary.totalExpense,
        balance: result.summary.balance,
        transactionCount: result.summary.transactionCount,
        accountId: result.summary.accountId ?? "",
        categoryId: result.summary.categoryId ?? "",
      };

      const parser = new Parser({
        fields: [
          "period",
          "startDate",
          "endDate",
          "totalIncome",
          "totalExpense",
          "balance",
          "transactionCount",
          "accountId",
          "categoryId",
        ],
      });

      const csv = parser.parse([csvRow]);

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.EXPORT,
          format: FileFormat.CSV,
          status: "SUCCESS",
          message: t(req, "EXPORT_SUMMARY_CSV_SUCCESS"),
        },
      });

      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="summary.csv"',
      );

      return res.send(csv);
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  exportSummaryExcel: async (req: AuthRequest, res: Response) => {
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

      const result = await buildSummary(userId, value);
      if ("errorKey" in result) {
        return res.status(400).json({
          message: t(req, result.errorKey),
        });
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Summary");

      worksheet.columns = [
        { header: "period", key: "period", width: 12 },
        { header: "startDate", key: "startDate", width: 25 },
        { header: "endDate", key: "endDate", width: 25 },
        { header: "totalIncome", key: "totalIncome", width: 15 },
        { header: "totalExpense", key: "totalExpense", width: 15 },
        { header: "balance", key: "balance", width: 15 },
        { header: "transactionCount", key: "transactionCount", width: 18 },
        { header: "accountId", key: "accountId", width: 40 },
        { header: "categoryId", key: "categoryId", width: 40 },
      ];

      worksheet.addRow({
        period: result.summary.period,
        startDate: result.summary.startDate.toISOString(),
        endDate: result.summary.endDate.toISOString(),
        totalIncome: result.summary.totalIncome,
        totalExpense: result.summary.totalExpense,
        balance: result.summary.balance,
        transactionCount: result.summary.transactionCount,
        accountId: result.summary.accountId ?? "",
        categoryId: result.summary.categoryId ?? "",
      });

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.EXPORT,
          format: FileFormat.EXCEL,
          status: "SUCCESS",
          message: t(req, "EXPORT_SUMMARY_EXCEL_SUCCESS"),
        },
      });

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="summary.xlsx"',
      );

      await workbook.xlsx.write(res);
      return res.end();
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default SummaryExportController;
