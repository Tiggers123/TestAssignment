import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import accountRoutes from "./routes/accountRoutes";
import authRouters from "./routes/authRoutes";
import categoryRoutes from "./routes/categoryRoutes";
import { authMiddleware, AuthRequest } from "./middlewares/authMiddleware";
import transactionRoutes from "./routes/transactionRoutes";
import summaryRoutes from "./routes/summaryRoutes";
import slipRoutes from "./routes/slipRoutes";
import budgetRoutes from "./routes/budgetRoutes";
import importExportRoutes from "./routes/importExportRoutes";

dotenv.config({ quiet: true });

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/uploads", express.static("uploads"));

app.get("/", (req, res) => {
  res.json({
    message: "Expense Tracker API",
  });
});

app.use("/auth", authRouters);
app.use("/accounts", accountRoutes);
app.use("/categories", categoryRoutes);
app.use("/transactions", transactionRoutes);
app.use("/summary", summaryRoutes);
app.use("/", slipRoutes);
app.use("/", budgetRoutes);
app.use("/", importExportRoutes);

app.get("/profile", authMiddleware, (req: AuthRequest, res) => {
  res.json({
    message: "This is protected route",
    user: req.user,
    sessionId: req.sessionId,
  });
});

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
