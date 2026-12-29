import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowRight, BriefcaseBusiness, ChevronDown, MapPin, Search, Sparkles } from "lucide-react";
import { api } from "../api/client";
import type { Job } from "../api/types";
import { HeroArt } from "../components/brand";
import { CompanyIcon, EmptyState, ErrorState, Loading, relativeDate } from "../components/ui";

interface JobPage { items: Job[]; nextCursor: string | null }

export function JobCard({ job }: { job: Job }) {
  return <Link to={"/jobs/" + job.id} className="job-card">
    <div className="card-company"><CompanyIcon name={job.company_name} /><span>{job.company_name}</span></div>
    <h3>{job.title}</h3>
    <div className="card-location"><MapPin size={15} />{job.location}</div>
    <p className="card-description">{job.description}</p>
    <div className="card-footer"><span>{relativeDate(job.created_at)}</span><span className="card-link">View role <ArrowRight size={16} /></span></div>
  </Link>;
}

export function ExplorePage() {
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const location = params.get("location") ?? "";
  const [input, setInput] = useState(search);
  const [place, setPlace] = useState(location);
  useEffect(() => { setInput(search); setPlace(location); }, [search, location]);
  const jobs = useInfiniteQuery({
    queryKey: ["jobs", search, location],
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ limit: "12" });
      if (search) query.set("search", search);
      if (location) query.set("location", location);
      if (pageParam) query.set("cursor", pageParam);
      return api<JobPage>("/jobs?" + query.toString());
    },
    getNextPageParam: (last) => last.nextCursor || undefined,
  });
  const items = jobs.data?.pages.flatMap((page) => page.items) ?? [];
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (input.trim()) next.set("search", input.trim());
    if (place) next.set("location", place);
    setParams(next);
  }
  function reset() { setInput(""); setPlace(""); setParams({}); }
  return <div className="page-stack">
    <section className="hero">
      <div className="hero-copy">
        <div className="hero-eyebrow"><Sparkles size={14} /> CAREER DISCOVERY</div>
        <h1>Your next opportunity<br />starts here<span>.</span></h1>
        <p>Discover open roles and take the next step in your career.</p>
      </div>
      <HeroArt />
    </section>
    <form className="search-panel" onSubmit={submit}>
      <label className="search-field"><Search size={21} /><span className="field-content"><span>Keyword</span>
        <input value={input} maxLength={160} onChange={(e) => setInput(e.target.value)} placeholder="Job title, skill or company" />
      </span></label>
      <div className="search-divider" />
      <label className="search-field location-field"><MapPin size={21} /><span className="field-content"><span>Location</span>
        <select value={place} onChange={(e) => setPlace(e.target.value)}>
          <option value="">All locations</option>
          {Array.from(new Set(["Kathmandu", "Lalitpur", "Pokhara", "Remote", ...(place ? [place] : [])])).map((value) => <option key={value} value={value}>{value}</option>)}
        </select></span><ChevronDown size={16} className="select-chevron" />
      </label>
      <button className="button primary search-button" type="submit"><Search size={17} />Search jobs</button>
    </form>
    <section className="opportunities">
      <div className="section-heading">
        <div><div className="section-kicker"><BriefcaseBusiness size={15} /> OPPORTUNITIES</div>
          <h2>{search || location ? "Search results" : "Explore open roles"}</h2>
          <p>{search || location ? "Roles matching your search." : "Browse the latest roles from employers on Pathway."}</p></div>
        <span className="sort-label"><ArrowDown size={15} />Newest first</span>
      </div>
      {(search || location) && <div className="filter-summary"><span>{[search, location].filter(Boolean).join(" · ")}</span><button onClick={reset}>Clear filters</button></div>}
      {jobs.isPending ? <Loading label="Loading open roles..." /> : jobs.isError ? <ErrorState error={jobs.error} retry={() => void jobs.refetch()} />
        : items.length === 0 ? <EmptyState title="No open roles found"><p>Try a different keyword or location.</p><button className="button secondary" onClick={reset}>Clear filters</button></EmptyState>
        : <><div className="jobs-grid">{items.map((job) => <JobCard key={job.id} job={job} />)}</div>
          {jobs.hasNextPage && <div className="load-more"><button className="button secondary" disabled={jobs.isFetchingNextPage} onClick={() => void jobs.fetchNextPage()}>
            {jobs.isFetchingNextPage ? "Loading..." : "Load more roles"} <ArrowDown size={16} /></button></div>}</>}
    </section>
  </div>;
}
