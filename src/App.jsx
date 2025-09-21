import React, { useEffect, useMemo, useState } from "react";
import "./App.css";

const POKE_LIST_URL = "https://pokeapi.co/api/v2/pokemon?limit=10000";

export default function App() {
  const [allNames, setAllNames] = useState([]); // {name, url}
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(null);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);

  const [matches, setMatches] = useState([]); // filtered names
  const [page, setPage] = useState(1);
  const PER_PAGE = 20;

  const [selectedName, setSelectedName] = useState(null);
  const [details, setDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState(null);

  // Fetch master list once
  useEffect(() => {
    let mounted = true;
    setLoadingList(true);
    fetch(POKE_LIST_URL)
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load Pokemon list");
        return r.json();
      })
      .then((data) => {
        if (!mounted) return;
        setAllNames(data.results || []);
        setListError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setListError(err.message || "Error");
      })
      .finally(() => mounted && setLoadingList(false));
    return () => (mounted = false);
  }, []);

  // debounce query -> debouncedQuery (300ms)
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query.trim().toLowerCase()), 300);
    return () => clearTimeout(id);
  }, [query]);

  // Filter matches whenever debouncedQuery or full list updates
  useEffect(() => {
    if (!debouncedQuery) {
      setMatches([]);
      setPage(1);
      return;
    }
    const q = debouncedQuery;
    const filtered = allNames
      .filter((p) => p.name.includes(q))
      .slice(0, 1000); // safety cap
    setMatches(filtered);
    setPage(1);
  }, [debouncedQuery, allNames]);

  // Paged slice for display
  const pagedMatches = useMemo(() => {
    const start = (page - 1) * PER_PAGE;
    return matches.slice(start, start + PER_PAGE);
  }, [matches, page]);

  // Load details for a pokemon name
  const loadDetails = async (name) => {
    if (!name) return;
    setSelectedName(name);
    setDetails(null);
    setDetailsError(null);
    setLoadingDetails(true);
    try {
      const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(name)}`);
      if (!res.ok) throw new Error("Pokemon not found");
      const json = await res.json();
      // normalize details we want
      const detail = {
        id: json.id,
        name: json.name,
        sprite:
          json.sprites?.other?.["official-artwork"]?.front_default ||
          json.sprites?.front_default ||
          null,
        types: (json.types || []).map((t) => t.type.name),
        height: json.height, // decimeters
        weight: json.weight, // hectograms
        stats: (json.stats || []).map((s) => ({ name: s.stat.name, base: s.base_stat })),
      };
      setDetails(detail);
    } catch (err) {
      setDetailsError(err.message || "Failed to load details");
    } finally {
      setLoadingDetails(false);
      setShowDropdown(false);
    }
  };

  // helper: select first match if user presses Enter when only one match
  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (pagedMatches.length > 0) {
        loadDetails(pagedMatches[0].name);
      } else if (matches.length === 1) {
        loadDetails(matches[0].name);
      }
    } else if (e.key === "ArrowDown") {
      setShowDropdown(true);
    } else if (e.key === "Escape") {
      setShowDropdown(false);
    }
  };

  return (
    <div className="pokedex-root">
      <header>
        <h1>Pokedox — Live Search</h1>
        <p className="subtitle">Type to search Pokémon (name search). Click a result to see details.</p>
      </header>

      <main>
        <section className="search-panel">
          <div className="search-row">
            <input
              aria-label="Search pokemon by name"
              placeholder={loadingList ? "Loading Pokémon list..." : "Search Pokémon (e.g. pikachu)"}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              onKeyDown={handleKeyDown}
              disabled={loadingList || !!listError}
              className="search-input"
            />
            <button
              className="clear-btn"
              onClick={() => {
                setQuery("");
                setMatches([]);
                setSelectedName(null);
                setDetails(null);
              }}
              title="Clear"
            >
              ×
            </button>
          </div>

          {listError && <div className="notice error">Error loading list: {listError}</div>}

          {/* Dropdown / results */}
          {showDropdown && debouncedQuery && (
            <div className="dropdown">
              <div className="matches-meta">
                {matches.length === 0 ? (
                  <span>No matches for “{debouncedQuery}”</span>
                ) : (
                  <span>
                    Showing {Math.min(matches.length, PER_PAGE)} of {matches.length} matching Pokémon
                  </span>
                )}
              </div>

              <ul className="results">
                {pagedMatches.map((p) => (
                  <li key={p.name} className="result" onClick={() => loadDetails(p.name)} tabIndex={0}>
                    <span className="result-name">{p.name}</span>
                    <small className="result-url">#{(p.url || "").split("/").slice(-2, -1)[0]}</small>
                  </li>
                ))}
              </ul>

              {/* Pagination controls */}
              {matches.length > PER_PAGE && (
                <div className="pagination">
                  <button onClick={() => setPage((s) => Math.max(1, s - 1))} disabled={page === 1}>
                    ‹ Prev
                  </button>
                  <div>Page {page} of {Math.ceil(matches.length / PER_PAGE)}</div>
                  <button onClick={() => setPage((s) => Math.min(Math.ceil(matches.length / PER_PAGE), s + 1))} disabled={page === Math.ceil(matches.length / PER_PAGE)}>
                    Next ›
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="display">
          <div className="list-area">
            {/* Quick top matches for convenience */}
            {!debouncedQuery && (
              <>
                <h3>Popular / first 20 Pokémon</h3>
                <ul className="grid">
                  {allNames.slice(0, 20).map((p) => (
                    <li key={p.name} className="card" onClick={() => loadDetails(p.name)}>
                      <div className="card-title">{p.name}</div>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {/* Details panel */}
            {loadingDetails && <div className="panel notice">Loading details...</div>}
            {detailsError && <div className="panel notice error">{detailsError}</div>}
            {details && (
              <div className="panel details">
                <div className="details-header">
                  <h2>{details.name} <span className="padded">#{details.id}</span></h2>
                  <div className="types">
                    {details.types.map((t) => <span key={t} className={"type tag " + t}>{t}</span>)}
                  </div>
                </div>

                <div className="details-body">
                  <div className="sprite">
                    {details.sprite ? <img src={details.sprite} alt={details.name} /> : <div className="no-sprite">No image</div>}
                  </div>

                  <div className="info">
                    <div><strong>Height:</strong> {details.height / 10} m</div>
                    <div><strong>Weight:</strong> {details.weight / 10} kg</div>

                    <div className="stats">
                      <h4>Base stats</h4>
                      <ul>
                        {details.stats.map((s) => (
                          <li key={s.name}><strong>{s.name}</strong>: {s.base}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!details && !loadingDetails && !debouncedQuery && (
              <div className="panel notice">Click any Pokémon above or search to see details.</div>
            )}
          </div>
        </section>
      </main>

      <footer>
        Data from <a href="https://pokeapi.co" target="_blank" rel="noreferrer">PokeAPI</a>.
      </footer>
    </div>
  );
}
