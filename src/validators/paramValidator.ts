import Joi from "joi";

export const idParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
});

export const transactionIdParamSchema = Joi.object({
  transactionId: Joi.string().uuid().required(),
});

