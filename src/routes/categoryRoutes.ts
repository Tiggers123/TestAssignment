import express from "express";
import CategoryController from "../controllers/CategoryController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = express.Router();

router.post("/", authMiddleware, CategoryController.create);
router.get("/", authMiddleware, CategoryController.list);
router.get("/:id", authMiddleware, CategoryController.detail);
router.put("/:id", authMiddleware, CategoryController.update);
router.delete("/:id", authMiddleware, CategoryController.delete);

export default router;
