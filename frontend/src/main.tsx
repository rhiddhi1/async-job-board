import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./features/auth";
import { Shell } from "./layouts/shell";
import { Guard } from "./routes/guard";
import { ExplorePage } from "./pages/explore";
import { AuthPage } from "./pages/auth";
import { JobDetailPage } from "./pages/job-detail";
import { ApplicationsPage } from "./pages/applications";
import { JobApplicantsPage, WorkspacePage } from "./pages/workspace";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});

function NotFound() {
  return <div className="state-box"><h1>Page not found</h1><Link className="button primary" to="/">Explore jobs</Link></div>;
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<ExplorePage />} />
            <Route path="jobs/:id" element={<JobDetailPage />} />
            <Route path="sign-in" element={<AuthPage key="login" mode="login" />} />
            <Route path="register" element={<AuthPage key="register" mode="register" />} />
            <Route element={<Guard roles={["applicant"]} />}>
              <Route path="applications" element={<ApplicationsPage />} />
            </Route>
            <Route element={<Guard roles={["recruiter", "admin"]} />}>
              <Route path="workspace" element={<WorkspacePage />} />
              <Route path="workspace/jobs/:id" element={<JobApplicantsPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </QueryClientProvider>,
);
