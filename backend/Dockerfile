FROM node:24-alpine

WORKDIR /app

# install deps first (better cache)
COPY package.json package-lock.json* ./
RUN npm install

# copy the rest (for build image)
COPY . .

EXPOSE 3000

# dev server (hot reload)
CMD ["npm", "run", "dev"]
