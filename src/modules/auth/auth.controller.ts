import type { Request, Response, CookieOptions } from "express";
import { z } from "zod";
import { AuthService } from "./auth.service";
import { loginSchema, refreshSchema, registerSchema } from "./auth.schema";

export function authController(service: AuthService, refreshDays = 30) {
  const cookieOptions: CookieOptions = {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/v1/auth",
  };
  const isWeb = (request: Request) => request.header("x-client-type") === "web";
  const cookieToken = (request: Request) => {
    const cookie = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith("pathway_refresh="));
    return cookie?.slice("pathway_refresh=".length) ?? "";
  };
  const sendTokens = (request: Request, response: Response, tokens: { refreshToken: string }) => {
    if (!isWeb(request)) return response.json(tokens);
    const { refreshToken, ...publicTokens } = tokens;
    response.cookie("pathway_refresh", refreshToken, { ...cookieOptions, maxAge: refreshDays * 86_400_000 });
    return response.json(publicTokens);
  };
  return {
    register: async (request: Request, response: Response) => {
      const input = registerSchema.parse(request.body);
      response.status(201);
      sendTokens(request, response, await service.register(input));
    },
    login: async (request: Request, response: Response) => {
      const input = loginSchema.parse(request.body);
      sendTokens(request, response, await service.login(input.email, input.password));
    },
    refresh: async (request: Request, response: Response) => {
      const input = refreshSchema.parse(isWeb(request) ? { refreshToken: cookieToken(request) } : request.body);
      sendTokens(request, response, await service.refresh(input.refreshToken));
    },
    logout: async (request: Request, response: Response) => {
      const input = z.object({ refreshToken: z.string().min(32) }).parse(isWeb(request) ? { refreshToken: cookieToken(request) } : request.body);
      await service.logout(input.refreshToken);
      if (isWeb(request)) response.clearCookie("pathway_refresh", cookieOptions);
      response.status(204).end();
    },
  };
}
