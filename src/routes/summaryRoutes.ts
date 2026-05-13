import express from "express";
import SummaryController from "../controllers/SummaryController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = express.Router();

router.get("/", authMiddleware, SummaryController.summary);

export default router;
