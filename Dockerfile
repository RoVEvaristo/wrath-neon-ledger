FROM php:8.2-apache

RUN a2enmod rewrite headers

COPY . /var/www/html/
RUN chown -R www-data:www-data /var/www/html

# Bind Apache to Render's dynamic PORT (defaults to 10000)
CMD ["sh", "-c", "sed -i \"s/Listen 80/Listen ${PORT:-10000}/g\" /etc/apache2/ports.conf && sed -i \"s/:80/:${PORT:-10000}/g\" /etc/apache2/sites-available/000-default.conf && apache2-foreground"]