import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { ArrowUpRight, BriefcaseBusiness, ChevronDown, CircleHelp, ClipboardList, Compass, LayoutGrid, LogOut, Menu, PanelsTopLeft, X } from "lucide-react";
import { useAuth } from "../features/auth";
import { BrandMark } from "../components/brand";

export function Shell() {
  const { user, logout, ready } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname;
  const title = path.startsWith("/workspace") ? "Recruiter workspace" : path.startsWith("/applications") ? "My applications"
    : path.startsWith("/sign-in") ? "Sign in" : path.startsWith("/register") ? "Create account" : path.startsWith("/jobs/") ? "Job details" : "Explore jobs";
  const closeMenus = () => { setMenuOpen(false); setAccountOpen(false); };
  const signOut = async () => {
    closeMenus();
    try { await logout(); } catch { /* The local session is still cleared. */ }
    navigate("/");
  };
  return <div className="app-shell">
    {menuOpen && <button className="sidebar-overlay" aria-label="Close navigation" onClick={closeMenus} />}
    <aside className={"sidebar" + (menuOpen ? " sidebar-open" : "")}>
      <Link to="/" className="brand" onClick={closeMenus}><BrandMark /><span>Pathway<span className="brand-dot">.</span></span></Link>
      <button className="mobile-close icon-button" aria-label="Close navigation" onClick={closeMenus}><X size={20} /></button>
      <div className="side-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        <NavLink to="/" end onClick={closeMenus}><Compass size={20} />Explore jobs</NavLink>
        {(!user || user.role === "applicant") && <NavLink to="/applications" onClick={closeMenus}><ClipboardList size={20} />My applications</NavLink>}
        {(!user || user.role !== "applicant") && <NavLink to="/workspace" onClick={closeMenus}><PanelsTopLeft size={20} />Recruiter workspace</NavLink>}
      </nav>
      <div className="side-bottom">
        <div className="side-divider" />
        <a className="side-help" href="/openapi.yaml" target="_blank" rel="noreferrer"><CircleHelp size={19} />API reference<ArrowUpRight size={15} /></a>
        <div className="side-caption"><span className="side-caption-icon"><BriefcaseBusiness size={17} /></span><span>Pathway workspace<small>Job board platform</small></span></div>
      </div>
    </aside>
    <div className="main-column">
      <header className="topbar">
        <div className="breadcrumbs">
          <button className="menu-toggle icon-button" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={22} /></button>
          <LayoutGrid size={17} className="crumb-icon" /><span className="crumb-root">Workspace</span><span className="crumb-slash">/</span><strong>{title}</strong>
        </div>
        <div className="header-actions">
          {ready && (user ? <div className="account-wrap">
            <button className="account-button" onClick={() => setAccountOpen(!accountOpen)} aria-expanded={accountOpen}>
              <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="account-name">{user.name}</span><ChevronDown size={15} />
            </button>
            {accountOpen && <div className="account-menu"><strong>{user.name}</strong><small>{user.email}</small><button onClick={signOut}><LogOut size={16} />Sign out</button></div>}
          </div> : <><Link className="header-signin" to="/sign-in">Sign in</Link><Link className="button primary header-register" to="/register">Create account <ArrowUpRight size={15} /></Link></>)}
        </div>
      </header>
      <main className="content"><Outlet /></main>
    </div>
  </div>;
}
