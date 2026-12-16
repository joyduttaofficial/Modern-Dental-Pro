<?php
// Modern Dental Pro – public, read-only MCP server (Streamable HTTP, stateless, JSON responses).
// Exposes only public product and contact information. No clinic or patient data, no auth.

declare(strict_types=1);

const SERVER_NAME = 'modern-dental-pro';
const SERVER_TITLE = 'Modern Dental Pro';
const SERVER_VERSION = '1.0.0';
const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SITE = 'https://dental.moderninnovix.com';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id');
header('Access-Control-Expose-Headers: Mcp-Protocol-Version');
header('Cache-Control: no-store');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if ($method !== 'POST') {
    // No server-initiated stream: this server only answers POSTed JSON-RPC.
    http_response_code(405);
    header('Allow: POST, OPTIONS');
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Use POST with a JSON-RPC message. Server card: ' . SITE . '/.well-known/mcp/server-card.json']);
    exit;
}

function product_info(): array
{
    return [
        'name' => 'Modern Dental Pro',
        'publisher' => 'Modern Innovix',
        'description' => 'Bengali and English dental practice management software for dentists, dental clinics and dental hospitals in Bangladesh.',
        'features' => [
            'Patient records with medical history and global patient search',
            'Appointment scheduling and a daily schedule',
            'Treatment plans and progress tracking',
            'Printable prescriptions',
            'Billing, payments and transactions in BDT',
            'Staff accounts with custom roles and permissions',
            'Clinic branding and a dashboard of key figures',
        ],
        'languages' => ['en', 'bn'],
        'url' => SITE . '/',
    ];
}

function contact_info(): array
{
    return [
        'company' => 'Modern Innovix',
        'email' => 'moderninnovix@gmail.com',
        'phone' => '+8801753503305',
        'whatsapp' => 'https://wa.me/8801753503305',
        'location' => 'Jashore, Bangladesh',
        'website' => 'https://moderninnovix.com/',
        'profiles' => [
            'https://facebook.com/moderninnovix',
            'https://linkedin.com/company/moderninnovix',
            'https://instagram.com/moderninnovix',
            'https://youtube.com/@moderninnovix',
        ],
    ];
}

const PAGES = [
    'home' => 'index.md',
    'llms' => 'llms.txt',
];
const PAGE_URLS = [
    'about' => '/about/',
    'contact' => '/contact/',
    'terms' => '/terms/',
    'privacy' => '/privacy/',
];

function tools(): array
{
    $readOnly = ['readOnlyHint' => true, 'destructiveHint' => false, 'idempotentHint' => true, 'openWorldHint' => false];
    return [
        [
            'name' => 'get_product_info',
            'title' => 'Product information',
            'description' => 'Describe Modern Dental Pro: what it is, who it is for, its features and supported languages.',
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()],
            'annotations' => $readOnly,
        ],
        [
            'name' => 'get_contact_info',
            'title' => 'Contact details',
            'description' => 'Get contact details for Modern Innovix, the company behind Modern Dental Pro: email, phone, WhatsApp, location and social profiles.',
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()],
            'annotations' => $readOnly,
        ],
        [
            'name' => 'get_page',
            'title' => 'Read a site page',
            'description' => 'Read a public page of the Modern Dental Pro website. "home" and "llms" return Markdown/text; the others return the page URL.',
            'inputSchema' => [
                'type' => 'object',
                'properties' => [
                    'page' => [
                        'type' => 'string',
                        'enum' => array_merge(array_keys(PAGES), array_keys(PAGE_URLS)),
                        'description' => 'Which page to read',
                    ],
                ],
                'required' => ['page'],
            ],
            'annotations' => $readOnly,
        ],
    ];
}

function text_result($value): array
{
    $text = is_string($value) ? $value : json_encode($value, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    return ['content' => [['type' => 'text', 'text' => $text]], 'isError' => false];
}

function error_result(string $message): array
{
    return ['content' => [['type' => 'text', 'text' => $message]], 'isError' => true];
}

function call_tool(string $name, array $args): array
{
    switch ($name) {
        case 'get_product_info':
            return text_result(product_info());
        case 'get_contact_info':
            return text_result(contact_info());
        case 'get_page':
            $page = is_string($args['page'] ?? null) ? $args['page'] : '';
            if (isset(PAGES[$page])) {
                $body = @file_get_contents(__DIR__ . '/' . PAGES[$page]);
                return $body === false ? error_result('Page unavailable.') : text_result($body);
            }
            if (isset(PAGE_URLS[$page])) {
                return text_result(SITE . PAGE_URLS[$page]);
            }
            return error_result('Unknown page. Use one of: ' . implode(', ', array_merge(array_keys(PAGES), array_keys(PAGE_URLS))));
    }
    throw new InvalidArgumentException('Unknown tool: ' . $name);
}

/** Returns a JSON-RPC response array, or null for notifications. */
function handle(array $msg): ?array
{
    $id = $msg['id'] ?? null;
    $method = $msg['method'] ?? null;
    $isRequest = array_key_exists('id', $msg);

    if (($msg['jsonrpc'] ?? null) !== '2.0' || !is_string($method)) {
        // A response or malformed message from the client: nothing to answer unless it carries an id.
        return $isRequest ? rpc_error($id, -32600, 'Invalid Request') : null;
    }
    if (!$isRequest) {
        return null; // notifications/initialized, notifications/cancelled, ...
    }

    $params = is_array($msg['params'] ?? null) ? $msg['params'] : [];

    switch ($method) {
        case 'initialize':
            $requested = $params['protocolVersion'] ?? null;
            $version = in_array($requested, SUPPORTED_VERSIONS, true) ? $requested : SUPPORTED_VERSIONS[0];
            return rpc_result($id, [
                'protocolVersion' => $version,
                'capabilities' => ['tools' => ['listChanged' => false]],
                'serverInfo' => ['name' => SERVER_NAME, 'title' => SERVER_TITLE, 'version' => SERVER_VERSION],
                'instructions' => 'Read-only public information about Modern Dental Pro, dental practice management software for Bangladesh by Modern Innovix.',
            ]);
        case 'ping':
            return rpc_result($id, new stdClass());
        case 'tools/list':
            return rpc_result($id, ['tools' => tools()]);
        case 'tools/call':
            $name = $params['name'] ?? '';
            $args = is_array($params['arguments'] ?? null) ? $params['arguments'] : [];
            try {
                return rpc_result($id, call_tool((string) $name, $args));
            } catch (InvalidArgumentException $e) {
                return rpc_error($id, -32602, $e->getMessage());
            }
        default:
            return rpc_error($id, -32601, 'Method not found: ' . $method);
    }
}

function rpc_result($id, $result): array
{
    return ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result];
}

function rpc_error($id, int $code, string $message): array
{
    return ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]];
}

function send($payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json');
    header('Mcp-Protocol-Version: ' . SUPPORTED_VERSIONS[0]);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}

if (!function_exists('array_is_list')) {
    function array_is_list(array $a): bool
    {
        return $a === [] || array_keys($a) === range(0, count($a) - 1);
    }
}

$raw = file_get_contents('php://input', false, null, 0, 65536);
$body = json_decode((string) $raw, true);

if (!is_array($body)) {
    send(rpc_error(null, -32700, 'Parse error'), 400);
    exit;
}

$isBatch = array_is_list($body) && $body !== [];
$messages = $isBatch ? $body : [$body];
$responses = [];
foreach ($messages as $m) {
    if (!is_array($m)) {
        $responses[] = rpc_error(null, -32600, 'Invalid Request');
        continue;
    }
    $r = handle($m);
    if ($r !== null) {
        $responses[] = $r;
    }
}

if ($responses === []) {
    http_response_code(202); // only notifications or client responses
    exit;
}
send($isBatch ? $responses : $responses[0]);
