<?php
declare(strict_types=1);

if (!function_exists('apply_security_headers')) {
    function trusted_proxy_addresses(): array
    {
        static $addresses = null;
        if (is_array($addresses)) {
            return $addresses;
        }

        $configured = $_SERVER['TRUSTED_PROXIES'] ?? $_ENV['TRUSTED_PROXIES'] ?? getenv('TRUSTED_PROXIES');
        if (!is_string($configured) || $configured === '') {
            $addresses = [];
            return $addresses;
        }

        $addresses = [];
        foreach (explode(',', $configured) as $address) {
            $address = trim($address);
            if (filter_var($address, FILTER_VALIDATE_IP) !== false) {
                $packedAddress = inet_pton($address);
                if ($packedAddress !== false) {
                    $addresses[bin2hex($packedAddress)] = true;
                }
            }
        }

        return $addresses;
    }

    function is_trusted_proxy(string $address): bool
    {
        $packedAddress = inet_pton($address);
        return $packedAddress !== false
            && isset(trusted_proxy_addresses()[bin2hex($packedAddress)]);
    }

    function request_is_https(): bool
    {
        $https = $_SERVER['HTTPS'] ?? '';
        if (is_string($https) && $https !== '' && strtolower($https) !== 'off') {
            return true;
        }

        $remoteAddress = $_SERVER['REMOTE_ADDR'] ?? '';
        $forwardedProto = $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '';

        return is_string($remoteAddress)
            && is_trusted_proxy($remoteAddress)
            && is_string($forwardedProto)
            && strtolower(trim($forwardedProto)) === 'https';
    }

    function request_client_address(): string
    {
        $remoteAddress = $_SERVER['REMOTE_ADDR'] ?? '';
        if (!is_string($remoteAddress)
            || filter_var($remoteAddress, FILTER_VALIDATE_IP) === false
        ) {
            return 'unknown';
        }
        if (!is_trusted_proxy($remoteAddress)) {
            return $remoteAddress;
        }

        $forwardedFor = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
        if (!is_string($forwardedFor) || strlen($forwardedFor) > 2048) {
            return $remoteAddress;
        }

        $forwardedAddresses = array_map('trim', explode(',', $forwardedFor));
        if (count($forwardedAddresses) > 20) {
            return $remoteAddress;
        }
        foreach ($forwardedAddresses as $address) {
            if (filter_var($address, FILTER_VALIDATE_IP) === false) {
                return $remoteAddress;
            }
        }

        $chain = $forwardedAddresses;
        $chain[] = $remoteAddress;
        while ($chain !== []) {
            $address = array_pop($chain);
            if (!is_trusted_proxy($address)) {
                return $address;
            }
        }

        return $remoteAddress;
    }

    function apply_security_headers(): void
    {
        if (headers_sent()) {
            return;
        }

        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header('Referrer-Policy: same-origin');
        header('Permissions-Policy: camera=(), geolocation=(), microphone=()');

        if (request_is_https()) {
            header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
        }
    }
}

apply_security_headers();
