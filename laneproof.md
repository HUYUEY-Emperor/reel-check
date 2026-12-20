# LANEPROOF · How to justify a loading decision

Fictional bench exercise, revision 1. Do not commit to the first compatible
strip. Find a distinct compatible strip for every feeder. For a feasible
batch minimize total unused usable pockets on loaded strips. Break ties
by the lexicographically smallest strip ID sequence in feeder ID order.
If impossible, show the smallest group of feeders that collectively has
fewer distinct eligible strips than feeders. Break ties by sorted feeder IDs.
Report the shared strip IDs and the shortfall. A shortage in this group
is sufficient to reject the batch, even if unused strips remain elsewhere.
