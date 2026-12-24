// Small original outline icons for Covered's navigation. No external icon font.
const paths={
 syllabus:'<path d="M5 4h14v16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm0 12h14M8 8h7m-7 4h5"/>',
 materials:'<path d="M3 7h7l2 2h9v11H3zM3 7V5h7l2 2h7v2"/>',
 lectures:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 9 5 3-5 3z"/>',
 questions:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 9a3 3 0 1 1 5 2c-1.5 1-2 1-2 3m0 3h.01"/>',
 mocks:'<circle cx="12" cy="13" r="8"/><path d="M10 2h4m-2 3V2m0 11V9m5-3 2-2"/>',
 planner:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',
 activity:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
 leaderboards:'<path d="M8 21h8m-4-4v4M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5"/>',
 profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>',
 admin:'<path d="m12 3 8 3v6c0 5-5 8-8 9-3-1-8-4-8-9V6zM9 12l2 2 4-4"/>',
 community:'<path d="M20 11a8 8 0 0 1-8 8 9 9 0 0 1-4-.9L3 20l1.9-5A8 8 0 1 1 20 11Z"/><path d="M8 11h8m-8 3h5"/>',
 people:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-2a7 5 0 0 1 14 0v2M16 5a3.5 3.5 0 0 1 0 7m2 3a5 5 0 0 1 4 5"/>',
 messages:'<path d="M3 5h18v14H3zM3 6l9 7 9-7"/>',
 privacy:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
 appearance:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};
export const navIcon=name=>'<svg class="nav-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.more)+'</svg>';
