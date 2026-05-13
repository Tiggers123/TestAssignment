import express from "express";
import TransactionController from "../controllers/TransactionController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = express.Router();

router.post("/", authMiddleware, TransactionController.create);
router.get("/", authMiddleware, TransactionController.list);
router.get("/:id", authMiddleware, TransactionController.detail);
router.put("/:id", authMiddleware, TransactionController.update);
router.delete("/:id", authMiddleware, TransactionController.delete);

export default router;
