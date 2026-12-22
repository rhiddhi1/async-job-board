import type { Request, Response } from "express";
import { z } from "zod";
import { AuthService } from "./auth.service";
import { loginSchema, refreshSchema, registerSchema } from "./auth.schema";

export function authController(service: AuthService) {
  return {
    register: async (request: Request, response: Response) => {
      const input = registerSchema.parse(request.body);
      response.status(201).json(await service.register(input));
    },
    login: async (request: Request, response: Response) => {
      const input = loginSchema.parse(request.body);
      response.json(await service.login(input.email, input.password));
    },
    refresh: async (request: Request, response: Response) => {
      const input = refreshSchema.parse(request.body);
      response.json(await service.refresh(input.refreshToken));
    },
    logout: async (request: Request, response: Response) => {
      const input = z.object({ refreshToken: z.string().min(32) }).parse(request.body);
      await service.logout(input.refreshToken);
      response.status(204).end();
    },
  };
}
