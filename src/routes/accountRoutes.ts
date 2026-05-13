import express from "express";
import AccountController from "../controllers/AccountController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = express.Router();

router.post("/", authMiddleware, AccountController.create);
router.get("/", authMiddleware, AccountController.list);
router.get("/:id", authMiddleware, AccountController.detail);
router.put("/:id", authMiddleware, AccountController.update);
router.delete("/:id", authMiddleware, AccountController.delete);

export default router;
