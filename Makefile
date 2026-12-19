.PHONY: install dev build preview docker-build

install:
	npm install --registry=https://registry.npmmirror.com

dev:
	npm run dev

build:
	npm run build

preview:
	npm run preview

docker-build:
	docker build -t ikuai-frontend:latest .
