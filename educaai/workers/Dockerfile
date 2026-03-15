FROM php:8.2-cli-alpine

WORKDIR /app

# System deps
RUN apk add --no-cache \
    git curl unzip supervisor \
    postgresql-dev \
    && docker-php-ext-install pdo pdo_pgsql \
    && curl -sS https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer

COPY composer.json composer.lock* ./
RUN composer install --no-dev --optimize-autoloader --no-interaction

COPY . .

# Supervisor for multiple workers
COPY supervisord.conf /etc/supervisor/conf.d/educaai.conf

CMD ["supervisord", "-n", "-c", "/etc/supervisor/conf.d/educaai.conf"]
