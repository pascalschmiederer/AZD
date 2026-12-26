# Why I built Advanced Zigbee Diagnostics (AZD)

**English** | [Deutsch](WARUM_AZD.de.md)

The idea for AZD came from my own experience with a larger Zigbee network.

Zigbee basically works well. As long as every device responds reliably, you hardly think about the network behind it. But once devices respond late, can't be reached at times or the whole network causes trouble, finding the cause quickly gets difficult.

**For me, the real problem is the lack of insight into what is actually happening in the Zigbee network.**

Zigbee2MQTT already offers a lot of information, including a network visualization. But this data is often only a snapshot. A network graph shows possible connections, but it doesn't necessarily answer the questions that matter:

- Which routers does a device actually communicate through?
- How does this path change over time?
- Which routers carry a particularly heavy load or matter to many devices?
- Are there devices that change their route unusually often?
- Where do delays, communication problems or possible bottlenecks arise?
- What changed in the network before a problem occurred?

The last question is the crucial one.

If a device caused trouble last night, a network map from this morning is of limited help. I want to be able to trace **what the network looked like and how it behaved at the time of the problem.**

## What AZD should do differently

That is why AZD is not meant to be just another interface for managing Zigbee devices.

**It is meant to be a diagnostic tool that observes network behavior over longer periods, makes connections visible and helps to find the cause.**

This includes above all the communication paths, either actual or reconstructed from the available diagnostic data, how they change, the quality of individual links, response times and possible dependencies between devices and routers.

It matters to me that the application distinguishes between measured, reconstructed and unknown information. Zigbee doesn't provide complete data for everything. AZD should therefore not pretend to a precision that isn't technically there.

## Why this matters to me

When there is a problem, I no longer want to add routers, pair devices again or restart the coordinator on a hunch.

Instead, I want to be able to see as clearly as possible **where a problem arises and which change actually improves something.**

After changes to the network, it should also be possible to check whether they have a positive effect in the long run.

In normal operation, AZD should use as few resources as possible and work mostly passively. The diagnosis itself should not put unnecessary load on the network.

## The long-term goal

Ideally, you don't have to start looking into diagnostics only once something has already failed.

AZD should collect data over a longer time and make changes visible, so that you can also spot problems that creep in slowly.

**In short: until now, you could mostly just watch a Zigbee network and change things on a hunch when there were problems. I want to turn it into a network whose behavior you can understand and analyze in a targeted way.**

Not more data for its own sake, but information you can actually use.
