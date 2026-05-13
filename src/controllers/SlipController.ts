import { Response } from "express";
import prisma from "../prismaClient";
import { AuthRequest } from "../middlewares/authMiddleware";
import { t } from "../utils/translator";
import { transactionIdParamSchema } from "../validators/paramValidator";

const SlipController = {
  upload: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error: paramsError, value: paramsValue } =
        transactionIdParamSchema.validate(req.params);

      if (paramsError) {
        return res.status(400).json({
          message: paramsError.details[0]?.message,
        });
      }

      const transactionId = paramsValue.transactionId;

      if (!req.file) {
        return res.status(400).json({
          message: t(req, "SLIP_REQUIRED"),
        });
      }

      const transaction = await prisma.transaction.findFirst({
        where: {
          id: transactionId,
          userId,
        },
      });

      if (!transaction) {
        return res.status(404).json({
          message: t(req, "TRANSACTION_NOT_FOUND"),
        });
      }

      const slip = await prisma.transactionSlip.upsert({
        where: {
          transactionId,
        },
        update: {
          originalName: req.file.originalname,
          fileName: req.file.filename,
          filePath: req.file.path,
          fileSize: req.file.size,
          mimeType: req.file.mimetype,
        },
        create: {
          transactionId,
          originalName: req.file.originalname,
          fileName: req.file.filename,
          filePath: req.file.path,
          fileSize: req.file.size,
          mimeType: req.file.mimetype,
        },
      });

      return res.status(201).json({
        message: t(req, "SLIP_UPLOADED"),
        slip,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default SlipController;
