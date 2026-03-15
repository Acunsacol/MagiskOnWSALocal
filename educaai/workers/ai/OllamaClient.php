<?php

namespace EducaAI;

use GuzzleHttp\Client;
use GuzzleHttp\Exception\GuzzleException;

class OllamaClient
{
    private Client $http;
    private string $model;
    private string $baseUrl;

    public function __construct()
    {
        $cfg = Config::ollama();
        $this->baseUrl = $cfg['url'];
        $this->model   = $cfg['model'];
        $this->http    = new Client(['timeout' => 120]);
    }

    public function generate(string $prompt, array $options = []): string
    {
        try {
            $res = $this->http->post("{$this->baseUrl}/api/generate", [
                'json' => array_merge([
                    'model'  => $this->model,
                    'prompt' => $prompt,
                    'stream' => false,
                    'options' => [
                        'temperature' => 0.7,
                        'num_predict' => 800,
                    ],
                ], $options),
            ]);

            $data = json_decode($res->getBody(), true);
            return trim($data['response'] ?? '');
        } catch (GuzzleException $e) {
            Logger::error("Ollama error: " . $e->getMessage());
            return '';
        }
    }

    public function generateJSON(string $prompt): array
    {
        $response = $this->generate($prompt . "\n\nResponde ÚNICAMENTE con JSON válido, sin texto adicional.");
        // Extract JSON from response
        if (preg_match('/\{[\s\S]*\}|\[[\s\S]*\]/u', $response, $matches)) {
            $decoded = json_decode($matches[0], true);
            if (json_last_error() === JSON_ERROR_NONE) {
                return $decoded;
            }
        }
        return [];
    }

    public function isAvailable(): bool
    {
        try {
            $res = $this->http->get("{$this->baseUrl}/api/version", ['timeout' => 3]);
            return $res->getStatusCode() === 200;
        } catch (\Throwable) {
            return false;
        }
    }
}
