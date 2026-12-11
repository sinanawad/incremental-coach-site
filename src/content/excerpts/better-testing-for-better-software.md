---
title: "Better testing for better software"
date: 2026-12-10
category: technical
tags: [testing, software-reliability]
source:
  title: "Better testing for better software"
  author: "Jon Seager"
  site: "Jon Seager"
  url: "https://jnsgr.uk/2026/12/better-testing-for-better-software/"
verdict: "Read it"
tldr: "Testing was never my favourite task, and in the agentic era a big CI test count is not enough. Jon gives a good overview of testing methods, but his reward-versus-complexity axes feel subjective and the topic mixes testing, verification, validation and simulation. The real problem is missing design and documentation up front: great software comes from great engineers, not from frameworks."
draft: false
---

Since I started programming, testing and testability have not been my favorite task. Any programmer and eventually software engineer, loves building things (in my case I liked more debugging them than building them), and spends less time than they should on testing and testability. During the years, different methodologies of testing have arisen. What was most appealing to me at the time was runtime tracing and reliability models of deterministic software. With the advent of large systems, specifically micro-service asynchronous designs - different paradigms were born. 

I still feel that our profession as software engineers is more about thinking, designing and planning than the actual writing of code. With the advent of the agentic revolution, this has been emphasized. This means we need to look at testing and reliability and find different approaches vs. `I have 2000 tests in my CI so I'm good` approach.

In this blog, Jon presents a high-level overview of different methods for testing software reliability. <br><br>Jon presents axes of reward vs. complexity from a talk he attended. The presented axes feel like gut feeling and a bit misleading in my opinion, Jon admits they are subjective. Also, Jon only slightly approached reliability metrics and runtime modeling - things I have experienced from hardware testing can be applied to software (e.g. HALT or HAST). I think the closest is what Antithesis brings.

Return on investment: creating models takes time and resources - both human and hardware.

I like the general topic of the blog, but we should not oversimplify. I personally think it is mixing a few things together - testing, verification (including formal), validation, and simulation.

My summary: biggest issue I see with modern software is the lack of proper design, preciseness and documentation from the get-go. Piling evolutionary code and then thinking of how to prove it is wrong. In my honest opinion, this is what is driving people to rewrite existing libraries, this leads them to a sense of safety modern frameworks will take care of software reliability.

Great software is written by great engineers. While a language or framework can help them avoid making mistakes, computer languages were created as means for humans to communicate with other humans, not to make mediocre engineers great.

Below are interesting excerpts from Jon’s blog.

> I recently attended [BugBash EU](https://gotocph.com/2026/pages/bug-bash-eu), where I heard a talk on this very topic. The speaker characterised the three pillars of testing for the modern era as “Properties, Simulations and Proofs”. This is an excellent framing, and I’d only modify it for my own purposes by adding “Model-based Tests” to the list - as an intermediate between simulations and proofs:

### Property-Based Testing [#](https://jnsgr.uk/2026/12/better-testing-for-better-software/#property-based-testing)

> To get started with property-based testing, you must first think about the constraints and shapes of your inputs and outputs

> Once answered, properties can be reduced to simple statements such as “adding an element to a set should not result in duplicates”.

### Deterministic Simulation Testing [#](https://jnsgr.uk/2026/12/better-testing-for-better-software/#deterministic-simulation-testing)

> For existing software that was not engineered from the ground-up for DST, [Antithesis](https://antithesis.com/) provides a platform that conducts more “generic” simulation testing, allowing you to get many of the benefits of the approach, 

### Model-based Testing [#](https://jnsgr.uk/2026/12/better-testing-for-better-software/#model-based-testing)

> Model-based testing (MBT) is somewhat more formal. It takes things a step further by focusing on stateful behaviour and using abstract models of a system’s expected behaviour. 

> … MBT has the steepest learning curve…

### Proofs [#](https://jnsgr.uk/2026/12/better-testing-for-better-software/#proofs)

> There are varying approaches to “proving” software including deductive verification with proof assistants (such as [Lean](https://lean-lang.org/), [Rocq](https://rocq-prover.org/) or [Isabelle](https://isabelle.in.tum.de/)), formal specification and refinement ([TLA+](https://lamport.azurewebsites.net/tla/tla.html)) where specifications define intended system behaviour and state transitions alongside the implementation, and dependently-typed or high-assurance languages which enforce invariants directly in code or specs (such as [SPARK](https://www.adacore.com/videos/introduction-to-formal-verification-with-spark)).

This relates to the ROI that I mentioned above.

> At the scale of something like a Linux distribution, complete formal proof is (in my opinion) a work of fiction, but it’s easy to see how proving certain high-leverage components such as [cryptography libraries](https://github.com/awslabs/aws-lc-verification), or aspects of the boot process could be beneficial to the correctness and attestability of a machine.
