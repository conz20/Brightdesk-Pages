param(
    [Parameter(Mandatory = $true)]
    [string]$PrinterNamesBase64
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

try {
    Add-Type -AssemblyName System.Printing
    Add-Type -AssemblyName ReachFramework
    $jsonBytes = [Convert]::FromBase64String($PrinterNamesBase64)
    $jsonText = [System.Text.Encoding]::UTF8.GetString($jsonBytes)
    $printerNames = @(ConvertFrom-Json -InputObject $jsonText)
    if ($printerNames.Count -gt 64) {
        throw 'Invalid printer request list.'
    }
    if ($printerNames.Count -eq 0) {
        [pscustomobject]@{ schema = 1; printers = @() } | ConvertTo-Json -Depth 6 -Compress
        exit 0
    }

    $server = New-Object System.Printing.LocalPrintServer
    $results = @(
        foreach ($printerName in $printerNames) {
            $queue = $null
            try {
                if ($printerName -isnot [string] -or $printerName.Length -lt 1 -or $printerName.Length -gt 256) {
                    continue
                }
                $queue = $server.GetPrintQueue($printerName)
                $capabilities = $queue.GetPrintCapabilities()
                if ($null -eq $capabilities) {
                    [pscustomobject]@{ name = $printerName; capabilities = $null }
                    continue
                }

                $evidence = @{}
                if ($null -eq $capabilities.OutputColorCapability) {
                    # PrintCapabilities documents a missing PageOutputColor node as no colour capability.
                    $evidence.colour = @()
                } else {
                    $evidence.colour = @($capabilities.OutputColorCapability | ForEach-Object { $_.ToString() })
                }
                if ($capabilities.DuplexingCapability -is [System.Collections.IEnumerable]) {
                    $evidence.duplex = @($capabilities.DuplexingCapability | ForEach-Object { $_.ToString() })
                }
                if ($capabilities.PagesPerSheetCapability -is [System.Collections.IEnumerable]) {
                    $evidence.pagesPerSheet = @($capabilities.PagesPerSheetCapability | ForEach-Object { [int]$_ })
                }
                if ($capabilities.PageMediaSizeCapability -is [System.Collections.IEnumerable]) {
                    $evidence.mediaSizes = @(
                        $capabilities.PageMediaSizeCapability | ForEach-Object {
                            if ($null -ne $_.PageMediaSizeName) { $_.PageMediaSizeName.ToString() }
                        }
                    )
                }
                if ($null -ne $capabilities.MaxCopyCount) {
                    $evidence.maxCopyCount = [int]$capabilities.MaxCopyCount
                }
                if ($capabilities.CollationCapability -is [System.Collections.IEnumerable]) {
                    $evidence.collation = @($capabilities.CollationCapability | ForEach-Object { $_.ToString() })
                }
                if ($capabilities.PageOrientationCapability -is [System.Collections.IEnumerable]) {
                    $evidence.orientation = @($capabilities.PageOrientationCapability | ForEach-Object { $_.ToString() })
                }

                [pscustomobject]@{ name = $printerName; capabilities = $evidence }
            } catch {
                [pscustomobject]@{ name = $printerName; capabilities = $null }
            } finally {
                if ($null -ne $queue) {
                    $queue.Dispose()
                }
            }
        }
    )
    $server.Dispose()
    [pscustomobject]@{ schema = 1; printers = $results } | ConvertTo-Json -Depth 6 -Compress
} catch {
    [Console]::Error.WriteLine(('Windows printer capability helper failed: ' + $_.Exception.Message))
    exit 2
}
