# STRIPFIT · Which strips can cover a feeder?

Fictional bench exercise, revision 1. Count pockets, not millimeters.
One strip serves at most one feeder. Never splice two strips or split one.
A pair is compatible only when its part codes match and the strip's lane
is allowed by the feeder. Budget two pockets at the lead and one at the
tail. A strip of n pockets can supply at most max(0, n - 3) placements.
Use its own capacity for each comparison. Total inventory is not proof of fit.
