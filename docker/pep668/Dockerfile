# Stock modern Debian: python3 + pip from apt, which is an externally managed
# environment under PEP 668. This is the exact shape of host where the old
# runtime `pip install --user git-filter-repo` died.
FROM node:22-trixie-slim

RUN apt-get update \
	&& apt-get install -y --no-install-recommends ca-certificates git python3 python3-pip \
	&& rm -rf /var/lib/apt/lists/*

# The fixture is worthless if the base image ever stops marking its interpreter
# as externally managed, so fail the build rather than pass a hollow test.
RUN test -e /usr/lib/python3.13/EXTERNALLY-MANAGED

RUN corepack enable && corepack prepare pnpm@10.22.0 --activate

WORKDIR /work
COPY docker/pep668/package.json /work/package.json
COPY dist/git-filter-repo.tgz /work/git-filter-repo.tgz
RUN pnpm install --prod --ignore-scripts

COPY docker/pep668/verify.cjs /work/verify.cjs
COPY docker/pep668/verify.mjs /work/verify.mjs

CMD ["node", "/work/verify.cjs"]
