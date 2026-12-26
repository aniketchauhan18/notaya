FROM node:22.14.0-bookworm
RUN echo "deb [check-valid-until=no] https://snapshot.debian.org/archive/debian/20250401T000000Z bookworm main" > /etc/apt/sources.list && \
    rm /etc/apt/sources.list.d/debian.sources && apt-get update && \
    apt-get install -y --no-install-recommends texlive-latex-extra texlive-fonts-recommended lmodern poppler-utils && \
    dpkg-query -W > /opt/tool-versions.txt
WORKDIR /opt/notaya
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx tsx scripts/environment/fetch-font.ts && npm run doctor -- --require full --smoke
CMD ["npm","test"]
