import express from "express";
import SlipController from "../controllers/SlipController";
import { authMiddleware } from "../middlewares/authMiddleware";
import { uploadSlip } from "../middlewares/uploadMiddleware";

const router = express.Router();

router.post(
  "/transactions/:transactionId/slip",
  authMiddleware,
  uploadSlip.single("slip"),
  SlipController.upload,
);

export default router;
