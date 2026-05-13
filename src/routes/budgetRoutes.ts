import express from "express";
import BudgetController from "../controllers/BudgetController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = express.Router();

router.post(
  "/monthly-budgets",
  authMiddleware,
  BudgetController.upsertMonthlyBudget,
);
router.get(
  "/monthly-budgets",
  authMiddleware,
  BudgetController.listMonthlyBudgets,
);
router.get("/daily-allowance", authMiddleware, BudgetController.dailyAllowance);

export default router;
