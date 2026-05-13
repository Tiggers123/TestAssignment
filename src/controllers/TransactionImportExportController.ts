import fs from "fs";
import { Response } from "express";
import { Parser } from "json2csv";
import { parse } from "csv-parse/sync";
import prisma from "../prismaClient";
import { AuthRequest } from "../middlewares/authMiddleware";
import {
  TransactionType,
  ImportExportType,
  FileFormat,
} from "../../generated/prisma";
import { censorBadWords } from "../utils/censorBadWords";
import { t } from "../utils/translator";
import ExcelJS from "exceljs";

type ImportTransactionItem = {
  accountId: string;
  categoryId: string;
  amount: string | number;
  type: "INCOME" | "EXPENSE";
  transactionDate: string;
  note?: string;
};

function cellToString(value: ExcelJS.CellValue | null | undefined): string {
  if (value === null || value === undefined) return "";

  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString();

  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text;
    if ("hyperlink" in value && typeof value.hyperlink === "string") {
      return value.hyperlink;
    }
    if ("formula" in value) {
      const formulaValue: any = value;
      if (formulaValue.result !== undefined && formulaValue.result !== null) {
        return String(formulaValue.result);
      }
      return "";
    }
    if ("richText" in value && Array.isArray((value as any).richText)) {
      return ((value as any).richText as any[])
        .map((part) => String(part?.text ?? ""))
        .join("");
    }
  }

  return String(value);
}

function cellToNumber(value: ExcelJS.CellValue | null | undefined): number {
  if (value === null || value === undefined) return NaN;
  if (typeof value === "number") return value;

  const asString = cellToString(value).trim();
  if (!asString) return NaN;

  return Number(asString);
}

function excelSerialToDate(excelSerial: number): Date {
  return new Date(Math.round((excelSerial - 25569) * 86400 * 1000));
}

function cellToDate(value: ExcelJS.CellValue | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value;

  if (typeof value === "number") {
    return excelSerialToDate(value);
  }

  const asString = cellToString(value).trim();
  if (!asString) return null;

  const d = new Date(asString);
  return Number.isNaN(d.getTime()) ? null : d;
}

const TransactionImportExportController = {
  exportJson: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const transactions = await prisma.transaction.findMany({
        where: {
          userId,
        },
        include: {
          account: true,
          category: true,
          slip: true,
        },
        orderBy: {
          transactionDate: "desc",
        },
      });

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.EXPORT,
          format: FileFormat.JSON,
          status: "SUCCESS",
          message: t(req, "EXPORT_JSON_SUCCESS"),
        },
      });

      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="transactions.json"',
      );

      return res.json({
        transactions,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  exportCsv: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const transactions = await prisma.transaction.findMany({
        where: {
          userId,
        },
        include: {
          account: true,
          category: true,
        },
        orderBy: {
          transactionDate: "desc",
        },
      });

      const csvData = transactions.map((item) => ({
        id: item.id,
        accountId: item.accountId,
        accountName: item.account.name,
        categoryId: item.categoryId,
        categoryName: item.category.name,
        amount: item.amount,
        type: item.type,
        transactionDate: item.transactionDate.toISOString(),
        note: item.note ?? "",
      }));

      const parser = new Parser({
        fields: [
          "id",
          "accountId",
          "accountName",
          "categoryId",
          "categoryName",
          "amount",
          "type",
          "transactionDate",
          "note",
        ],
      });

      const csv = parser.parse(csvData);

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.EXPORT,
          format: FileFormat.CSV,
          status: "SUCCESS",
          message: t(req, "EXPORT_CSV_SUCCESS"),
        },
      });

      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="transactions.csv"',
      );

      return res.send(csv);
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  importJson: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: t(req, "JSON_FILE_REQUIRED"),
        });
      }

      const fileContent = fs.readFileSync(req.file.path, "utf-8");
      const parsed = JSON.parse(fileContent);

      const items = Array.isArray(parsed) ? parsed : parsed.transactions;

      if (!Array.isArray(items)) {
        return res.status(400).json({
          message: t(req, "INVALID_JSON_FORMAT"),
        });
      }

      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];

      for (const item of items) {
        try {
          const account = await prisma.account.findFirst({
            where: {
              id: item.accountId,
              userId,
              deletedAt: null,
            },
          });

          if (!account) {
            failedCount++;
            errors.push(`${t(req, "ACCOUNT_NOT_FOUND")}: ${item.accountId}`);
            continue;
          }

          const category = await prisma.category.findFirst({
            where: {
              id: item.categoryId,
              userId,
              deletedAt: null,
            },
          });

          if (!category) {
            failedCount++;
            errors.push(`${t(req, "CATEGORY_NOT_FOUND")}: ${item.categoryId}`);
            continue;
          }

          if (category.type !== item.type) {
            failedCount++;
            errors.push(
              `${t(req, "CATEGORY_TYPE_NOT_MATCH")}: ${item.categoryId}`,
            );
            continue;
          }

          await prisma.transaction.create({
            data: {
              userId,
              accountId: item.accountId,
              categoryId: item.categoryId,
              amount: Number(item.amount),
              type:
                item.type === "INCOME"
                  ? TransactionType.INCOME
                  : TransactionType.EXPENSE,
              transactionDate: new Date(item.transactionDate),
              note: censorBadWords(item.note) ?? null,
            },
          });

          successCount++;
        } catch (error: any) {
          failedCount++;
          errors.push(error.message);
        }
      }

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.IMPORT,
          format: FileFormat.JSON,
          fileName: req.file.originalname,
          status: failedCount === 0 ? "SUCCESS" : "PARTIAL_SUCCESS",
          message: `${t(req, "IMPORTED")} ${successCount} ${t(
            req,
            "SUCCESS",
          )}, ${failedCount} ${t(req, "FAILED")}`,
        },
      });

      return res.json({
        message: t(req, "IMPORT_JSON_COMPLETED"),
        successCount,
        failedCount,
        errors,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  importCsv: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: t(req, "CSV_FILE_REQUIRED"),
        });
      }

      const fileContent = fs.readFileSync(req.file.path, "utf-8");

      const records = parse(fileContent, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as ImportTransactionItem[];

      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];

      for (const item of records) {
        try {
          const account = await prisma.account.findFirst({
            where: {
              id: item.accountId,
              userId,
              deletedAt: null,
            },
          });

          if (!account) {
            failedCount++;
            errors.push(`${t(req, "ACCOUNT_NOT_FOUND")}: ${item.accountId}`);
            continue;
          }

          const category = await prisma.category.findFirst({
            where: {
              id: item.categoryId,
              userId,
              deletedAt: null,
            },
          });

          if (!category) {
            failedCount++;
            errors.push(`${t(req, "CATEGORY_NOT_FOUND")}: ${item.categoryId}`);
            continue;
          }

          if (category.type !== item.type) {
            failedCount++;
            errors.push(
              `${t(req, "CATEGORY_TYPE_NOT_MATCH")}: ${item.categoryId}`,
            );
            continue;
          }

          await prisma.transaction.create({
            data: {
              userId,
              accountId: item.accountId,
              categoryId: item.categoryId,
              amount: Number(item.amount),
              type:
                item.type === "INCOME"
                  ? TransactionType.INCOME
                  : TransactionType.EXPENSE,
              transactionDate: new Date(item.transactionDate),
              note: censorBadWords(item.note) ?? null,
            },
          });

          successCount++;
        } catch (error: any) {
          failedCount++;
          errors.push(error.message);
        }
      }

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.IMPORT,
          format: FileFormat.CSV,
          fileName: req.file.originalname,
          status: failedCount === 0 ? "SUCCESS" : "PARTIAL_SUCCESS",
          message: `${t(req, "IMPORTED")} ${successCount} ${t(
            req,
            "SUCCESS",
          )}, ${failedCount} ${t(req, "FAILED")}`,
        },
      });

      return res.json({
        message: t(req, "IMPORT_CSV_COMPLETED"),
        successCount,
        failedCount,
        errors,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  exportExcel: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const transactions = await prisma.transaction.findMany({
        where: {
          userId,
        },
        include: {
          account: true,
          category: true,
        },
        orderBy: {
          transactionDate: "desc",
        },
      });

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Transactions");

      worksheet.columns = [
        { header: "id", key: "id", width: 40 },
        { header: "accountId", key: "accountId", width: 40 },
        { header: "accountName", key: "accountName", width: 20 },
        { header: "categoryId", key: "categoryId", width: 40 },
        { header: "categoryName", key: "categoryName", width: 20 },
        { header: "amount", key: "amount", width: 15 },
        { header: "type", key: "type", width: 15 },
        { header: "transactionDate", key: "transactionDate", width: 25 },
        { header: "note", key: "note", width: 30 },
      ];

      for (const item of transactions) {
        worksheet.addRow({
          id: item.id,
          accountId: item.accountId,
          accountName: item.account.name,
          categoryId: item.categoryId,
          categoryName: item.category.name,
          amount: item.amount,
          type: item.type,
          transactionDate: item.transactionDate.toISOString(),
          note: item.note ?? "",
        });
      }

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.EXPORT,
          format: FileFormat.EXCEL,
          status: "SUCCESS",
          message: t(req, "EXPORT_EXCEL_SUCCESS"),
        },
      });

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="transactions.xlsx"',
      );

      await workbook.xlsx.write(res);
      return res.end();
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  importExcel: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: t(req, "EXCEL_FILE_REQUIRED"),
        });
      }

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(req.file.path);

      const worksheet =
        workbook.getWorksheet("Transactions") || workbook.worksheets[0];

      if (!worksheet) {
        return res.status(400).json({
          message: t(req, "EXCEL_WORKSHEET_NOT_FOUND"),
        });
      }

      let successCount = 0;
      let failedCount = 0;
      const errors: string[] = [];

      const rows: Array<{
        accountId: string;
        categoryId: string;
        amount: number;
        type: string;
        transactionDate: Date | null;
        note: string | null;
      }> = [];

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;

        const accountId = cellToString(row.getCell(2).value).trim();
        const categoryId = cellToString(row.getCell(4).value).trim();
        const amount = cellToNumber(row.getCell(6).value);
        const type = cellToString(row.getCell(7).value).trim();
        const transactionDate = cellToDate(row.getCell(8).value);
        const noteRaw = cellToString(row.getCell(9).value).trim();

        rows.push({
          accountId,
          categoryId,
          amount,
          type,
          transactionDate,
          note: noteRaw ? noteRaw : null,
        });
      });

      for (const item of rows) {
        try {
          if (!item.accountId) {
            failedCount++;
            errors.push(t(req, "ACCOUNT_ID_REQUIRED"));
            continue;
          }

          if (!item.categoryId) {
            failedCount++;
            errors.push(t(req, "CATEGORY_ID_REQUIRED"));
            continue;
          }

          if (!Number.isFinite(item.amount) || item.amount <= 0) {
            failedCount++;
            errors.push(t(req, "INVALID_AMOUNT"));
            continue;
          }

          if (!item.transactionDate) {
            failedCount++;
            errors.push(t(req, "INVALID_TRANSACTION_DATE"));
            continue;
          }

          const account = await prisma.account.findFirst({
            where: {
              id: item.accountId,
              userId,
              deletedAt: null,
            },
          });

          if (!account) {
            failedCount++;
            errors.push(`${t(req, "ACCOUNT_NOT_FOUND")}: ${item.accountId}`);
            continue;
          }

          const category = await prisma.category.findFirst({
            where: {
              id: item.categoryId,
              userId,
              deletedAt: null,
            },
          });

          if (!category) {
            failedCount++;
            errors.push(`${t(req, "CATEGORY_NOT_FOUND")}: ${item.categoryId}`);
            continue;
          }

          if (item.type !== "INCOME" && item.type !== "EXPENSE") {
            failedCount++;
            errors.push(`${t(req, "INVALID_TRANSACTION_TYPE")}: ${item.type}`);
            continue;
          }

          if (category.type !== item.type) {
            failedCount++;
            errors.push(
              `${t(req, "CATEGORY_TYPE_NOT_MATCH")}: ${item.categoryId}`,
            );
            continue;
          }

          await prisma.transaction.create({
            data: {
              userId,
              accountId: item.accountId,
              categoryId: item.categoryId,
              amount: Number(item.amount),
              type:
                item.type === "INCOME"
                  ? TransactionType.INCOME
                  : TransactionType.EXPENSE,
              transactionDate: item.transactionDate,
              note: censorBadWords(item.note) ?? null,
            },
          });

          successCount++;
        } catch (error: any) {
          failedCount++;
          errors.push(error.message);
        }
      }

      await prisma.importExportLog.create({
        data: {
          userId,
          type: ImportExportType.IMPORT,
          format: FileFormat.EXCEL,
          fileName: req.file.originalname,
          status: failedCount === 0 ? "SUCCESS" : "PARTIAL_SUCCESS",
          message: `${t(req, "IMPORTED")} ${successCount} ${t(
            req,
            "SUCCESS",
          )}, ${failedCount} ${t(req, "FAILED")}`,
        },
      });

      return res.json({
        message: t(req, "IMPORT_EXCEL_COMPLETED"),
        successCount,
        failedCount,
        errors,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default TransactionImportExportController;
