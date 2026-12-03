---
permalink: discussions/announcing-v1.0.1/
layout: default
title: Announcing coreforge v1.0.1
description: coreforge v1.0.1 makes the shell white-label and gives a stamped site a safe update path.
version: 1.0.1
nav_order: 21
---

# Announcing coreforge v1.0.1

coreforge v1.0.1 is the white-label cut: the template a site is stamped from no longer sells coreforge, and a stamped site can move to a newer shell without losing its own work.

## The template is white-label

The tagline, description, keywords, badge, home meta, and site version are tokens; the docs home, the release-post index, the docs nav, the landing, and the docs caller are hand-kept placeholders. The fake v1.0.0 announcement no longer ships. A fresh stamp carries a README, CHANGELOG, DEPLOY, LICENSE, AGENTS, and labs/TASKS; its package has `npm test`, engines, and exact coreforge/prestruct pins, and its publish ladder is `workflow_dispatch` until the adopter opts in.

## The update path

`coreforge update` moves a stamped site to the installed shell. The shell/site/generated contract is explicit: an unmodified shell file moves, a modified one is never touched and lands in `.coreforge/updates/`, and a site-owned file is never overwritten. `package.json` gets a managed-key merge. `--check` is the fleet probe; `--adopt` baselines a site stamped before the receipt existed; the doctor names the version and conflict state. `create` writes the receipt at `.coreforge/stamp.json`.

## The 1.0.0 polish batch

The wordmark is one flex item; the robots meta, js-yaml 5, the verify-release `--allow` prefix rule, the adopt-icons accent matcher, and prestruct owning `robots.txt` all ride this cut. The docs deploy now refuses a stale derived surface, and the brand census ignores comment blocks.

The npm tarball is the receipt: `npm view coreforge version` reads 1.0.1.
