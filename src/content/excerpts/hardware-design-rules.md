---
title: "Hardware design rules"
date: 2026-12-07
category: technical
tags: [embedded, hardware]
source:
  title: "21 Hardware Design Rules You Should NEVER Break"
  author: "John Teel"
  site: "Predictable Designs"
  url: "https://predictabledesigns.com/hardware-design-rules-never-break/"
tldr: "An article that took me back to designing motion and data acquisition controllers. Some rules were new to me and I weigh a few differently, but I saved the ones I liked, above all a secure, recoverable firmware update path."
draft: false
---

I just loved this [article](https://predictabledesigns.com/hardware-design-rules-never-break/), reminded me of the good old times designing motion and data acquisition controllers. A few of the design rules were unfamiliar, and some of them I might disagree on how important they are but loved a few points, below I needed to quote them to remember 🙂

Check out the original article, good read!

> Rule #21 – NEVER Put Connectors on Opposite Edges of the Board

> Rule #19 – NEVER Design a Board Without Test Points

> Rule #13 – NEVER Skip ESD Protection on External Connections

This might be my favorite, had a lovely time designing dual image flashing back in the day, with a recovery shell on RS232

> Rule #10 – NEVER Ship Without a Secure, Recoverable Firmware Update Path
