import { Response } from "express";
import prisma from "../prismaClient";
import { AuthRequest } from "../middlewares/authMiddleware";
import {
  createCategorySchema,
  updateCategorySchema,
} from "../validators/categoryValidator";
import { idParamSchema } from "../validators/paramValidator";
import { t } from "../utils/translator";

const CategoryController = {
  create: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error, value } = createCategorySchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const category = await prisma.category.create({
        data: {
          userId,
          name: value.name,
          type: value.type,
        },
      });

      return res.status(201).json({
        message: t(req, "CATEGORY_CREATED"),
        category,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  list: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const categories = await prisma.category.findMany({
        where: {
          userId,
          deletedAt: null,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      return res.json({
        categories,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  detail: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error: paramsError, value: paramsValue } = idParamSchema.validate(
        req.params,
      );

      if (paramsError) {
        return res.status(400).json({
          message: paramsError.details[0]?.message,
        });
      }

      const id = paramsValue.id;

      const category = await prisma.category.findFirst({
        where: {
          id,
          userId,
          deletedAt: null,
        },
      });

      if (!category) {
        return res.status(404).json({
          message: t(req, "CATEGORY_NOT_FOUND"),
        });
      }

      return res.json({
        category,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  update: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error: paramsError, value: paramsValue } = idParamSchema.validate(
        req.params,
      );

      if (paramsError) {
        return res.status(400).json({
          message: paramsError.details[0]?.message,
        });
      }

      const id = paramsValue.id;

      const { error, value } = updateCategorySchema.validate(req.body);

      if (error) {
        return res.status(400).json({
          message: error.details[0]?.message,
        });
      }

      const category = await prisma.category.findFirst({
        where: {
          id,
          userId,
          deletedAt: null,
        },
      });

      if (!category) {
        return res.status(404).json({
          message: t(req, "CATEGORY_NOT_FOUND"),
        });
      }

      const updatedCategory = await prisma.category.update({
        where: {
          id,
        },
        data: {
          name: value.name,
          type: value.type,
        },
      });

      return res.json({
        message: t(req, "CATEGORY_UPDATED"),
        category: updatedCategory,
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },

  delete: async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: t(req, "UNAUTHORIZED"),
        });
      }

      const { error: paramsError, value: paramsValue } = idParamSchema.validate(
        req.params,
      );

      if (paramsError) {
        return res.status(400).json({
          message: paramsError.details[0]?.message,
        });
      }

      const id = paramsValue.id;

      const category = await prisma.category.findFirst({
        where: {
          id,
          userId,
          deletedAt: null,
        },
      });

      if (!category) {
        return res.status(404).json({
          message: t(req, "CATEGORY_NOT_FOUND"),
        });
      }

      await prisma.category.update({
        where: {
          id,
        },
        data: {
          isActive: false,
          deletedAt: new Date(),
        },
      });

      return res.json({
        message: t(req, "CATEGORY_DELETED"),
      });
    } catch (error: any) {
      return res.status(500).json({
        message: error.message,
      });
    }
  },
};

export default CategoryController;
