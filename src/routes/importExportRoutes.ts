import express from "express";
import TransactionImportExportController from "../controllers/TransactionImportExportController";
import SummaryExportController from "../controllers/SummaryExportController";
import { authMiddleware } from "../middlewares/authMiddleware";
import { uploadImportFile } from "../middlewares/fileUploadMiddleware";

const router = express.Router();

router.get(
  "/export/json",
  authMiddleware,
  TransactionImportExportController.exportJson,
);
router.get(
  "/export/csv",
  authMiddleware,
  TransactionImportExportController.exportCsv,
);
router.get(
  "/export/excel",
  authMiddleware,
  TransactionImportExportController.exportExcel,
);

router.get(
  "/summary/export/json",
  authMiddleware,
  SummaryExportController.exportSummaryJson,
);
router.get(
  "/summary/export/csv",
  authMiddleware,
  SummaryExportController.exportSummaryCsv,
);
router.get(
  "/summary/export/excel",
  authMiddleware,
  SummaryExportController.exportSummaryExcel,
);

router.post(
  "/import/json",
  authMiddleware,
  uploadImportFile.single("file"),
  TransactionImportExportController.importJson,
);

router.post(
  "/import/csv",
  authMiddleware,
  uploadImportFile.single("file"),
  TransactionImportExportController.importCsv,
);

router.post(
  "/import/excel",
  authMiddleware,
  uploadImportFile.single("file"),
  TransactionImportExportController.importExcel,
);

export default router;
