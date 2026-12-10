param(
    [string]$DataDirectory = 'D:\AI\Luminary',
    [ValidateRange(1024, 65535)]
    [int]$Port = 11437
)

$ErrorActionPreference = 'Stop'
$ollama = (Get-Command ollama.exe -ErrorAction Stop).Source
$env:OLLAMA_HOST = "127.0.0.1:$Port"
$env:OLLAMA_MODELS = Join-Path $DataDirectory 'models'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_DEBUG_LOG_REQUESTS = 'false'
$env:OLLAMA_CONTEXT_LENGTH = '4096'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_MAX_QUEUE = '8'

& $ollama serve
exit $LASTEXITCODE
