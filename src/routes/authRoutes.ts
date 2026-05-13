import express from "express";
import AuthController from "../controllers/AuthController";
import { authMiddleware } from "../middlewares/authMiddleware";

const router = express.Router();
router.post("/register", AuthController.register);
router.post("/login", AuthController.login);

router.get("/me", authMiddleware, AuthController.me);
router.get("/sessions", authMiddleware, AuthController.sessions);
router.post("/logout", authMiddleware, AuthController.logout);
router.post("/logout-all", authMiddleware, AuthController.logoutAll);

export default router;
