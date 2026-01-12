package com.zhihui.terminal.android

import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.util.Log
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.print.printlib.export.PrintApis
import com.print.printlib.export.preDefiniation
import org.json.JSONArray
import org.json.JSONObject

import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import android.os.Handler
import android.os.Looper
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.Color

class PrintModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
    private val TAG = "PrintModule"
    private val ENCODE = "gb2312"
    private var printApis: PrintApis? = null
    private var objId: Int = 0
    private var printName: String = ""
    private var printPort: Any? = null
    
    // Create Main Thread Handler
    private val handler = Handler(Looper.getMainLooper())
    
    private val bluetoothAdapter: BluetoothAdapter? = BluetoothAdapter.getDefaultAdapter()
    private var foundDevices = ArrayList<BluetoothDevice>()

    init {
        initializePrintApis()
    }

    private fun initializePrintApis(force: Boolean = false) {
        if (printApis != null && !force) return

        val context = currentActivity ?: reactContext.applicationContext
        
        val latch = CountDownLatch(1)
        
        val initRunnable = Runnable {
            try {
                Log.d(TAG, "Initializing PrintApis on Main Thread with context: $context")
                printApis = PrintApis(context, handler)
                printApis?.CON_SetLogLevel(3)
                Log.d(TAG, "PrintApis initialized success")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to initialize PrintApis", e)
            } finally {
                latch.countDown()
            }
        }

        if (Looper.myLooper() == Looper.getMainLooper()) {
            initRunnable.run()
        } else {
            Log.d(TAG, "Posting init to Main Thread")
            handler.post(initRunnable)
            try {
                val success = latch.await(3, TimeUnit.SECONDS)
                if (!success) Log.e(TAG, "Timed out waiting for PrintApis init")
            } catch (e: InterruptedException) {
                Log.e(TAG, "Interrupted waiting for PrintApis init", e)
            }
        }
    }

    override fun getName(): String {
        return "PrintModule"
    }

    @ReactMethod
    fun getPairedDevices(promise: Promise) {
        try {
            if (bluetoothAdapter == null) {
                promise.reject("NO_BLUETOOTH", "Bluetooth not supported")
                return
            }
            
            val pairedDevices = bluetoothAdapter.bondedDevices
            val devices = Arguments.createArray()
            
            pairedDevices?.forEach { device ->
                val map = Arguments.createMap()
                map.putString("name", device.name ?: "Unknown Device")
                map.putString("address", device.address)
                devices.pushMap(map)
            }
            promise.resolve(devices)
        } catch (e: Exception) {
            promise.reject("PAIRED_DEVICES_ERROR", e.message)
        }
    }

    @ReactMethod
    fun scanBluetooth(promise: Promise) {
        Log.d(TAG, "scanBluetooth called")
        foundDevices.clear()
        
        if (bluetoothAdapter == null) {
            promise.reject("NO_BLUETOOTH", "Bluetooth not supported")
            return
        }

        if (!bluetoothAdapter.isEnabled) {
            promise.reject("BLUETOOTH_DISABLED", "Bluetooth is disabled")
            return
        }

        val filter = IntentFilter(BluetoothDevice.ACTION_FOUND)
        reactContext.registerReceiver(receiver, filter)

        if (bluetoothAdapter.isDiscovering) {
            bluetoothAdapter.cancelDiscovery()
        }
        
        bluetoothAdapter.startDiscovery()
        Log.d(TAG, "Bluetooth discovery started")
        promise.resolve(true)
    }

    @ReactMethod
    fun stopScan() {
        Log.d(TAG, "stopScan called")
        try {
            reactContext.unregisterReceiver(receiver)
        } catch (e: IllegalArgumentException) {
            // Receiver not registered
        }
        try {
            if (bluetoothAdapter?.isDiscovering == true) {
                bluetoothAdapter.cancelDiscovery()
            }
        } catch (e: Exception) {
             Log.e(TAG, "Error stopping scan", e)
        }
    }

    @ReactMethod
    fun getSupportPrinters(promise: Promise) {
         try {
             val printers = printApis?.CON_GetSupportPrinters()
             val array = Arguments.createArray()
             printers?.forEach {
                 array.pushString(it)
             }
             Log.d(TAG, "Supported printers: $printers")
             promise.resolve(array)
         } catch (e: Exception) {
             promise.reject("GET_PRINTERS_ERROR", e.message)
         }
    }

    @ReactMethod
    fun connect(printName: String, printPort: String, promise: Promise) {
        Log.d(TAG, "Attempting to connect to: $printName ($printPort)")
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Log.d(TAG, "Has MANAGE_EXTERNAL_STORAGE: ${Environment.isExternalStorageManager()}")
        }
        
        ensureLogDir()

        try {
            // Check if we are already connected to this device
            if (objId > 0 && this.printName == printName && this.printPort == printPort) {
                 Log.d(TAG, "Already connected to $printName")
                 promise.resolve(true)
                 return
            }

            if (objId > 0) {
                Log.d(TAG, "Closing previous connection (objId=$objId)")
                printApis?.CON_CloseDevices(objId)
                objId = 0
            }

            initializePrintApis(true)

            // Auto-detect correct printer model name if the passed one (likely Bluetooth name) is not supported
            val supported = printApis?.CON_GetSupportPrinters()
            Log.d(TAG, "Supported printers from SDK: $supported")
            
            var effectivePrintName = printName
            if (supported != null && !supported.contains(printName)) {
                Log.w(TAG, "Provided name '$printName' is not a known Printer Model. Searching for default...")
                // Try RD-V3 first (common model), then fallback to first available
                if (supported.contains("RD-V3")) {
                    effectivePrintName = "RD-V3"
                    Log.i(TAG, "Overriding '$printName' with RD-V3 (common model)")
                } else if (supported.isNotEmpty()) {
                    effectivePrintName = supported[0]
                    Log.i(TAG, "Overriding '$printName' with default printer model: '$effectivePrintName'")
                }
            }

            this.printName = effectivePrintName // Update state with effective name

            Log.d(TAG, "Calling CON_ConnectDevices (Classic) with model: $effectivePrintName, port: $printPort")
            printApis?.setPacketSize(256)
            var id = printApis?.CON_ConnectDevices(effectivePrintName, printPort) ?: 0
            
            Log.d(TAG, "CON_ConnectDevices returned: $id")

            if (id <= 0) {
                Log.d(TAG, "Classic connection failed (id=$id). Attempting CON_ConnectDevices_ble...")
                val activity = currentActivity
                if (activity != null) {
                    try {
                        id = printApis?.CON_ConnectDevices_ble(activity, effectivePrintName, printPort) ?: 0
                        Log.d(TAG, "CON_ConnectDevices_ble returned: $id")
                        
                        if (id <= 0) {
                             Log.e(TAG, "BLE Connection failed with code: $id. Model: $effectivePrintName, Address: $printPort")
                        }

                    } catch (e: Exception) {
                        Log.e(TAG, "CON_ConnectDevices_ble failed with exception", e)
                    }
                } else {
                    Log.w(TAG, "Current Activity is null, cannot attempt BLE connection")
                }
            }

            if (id > 0) {
                objId = id
                this.printPort = printPort
                Log.i(TAG, "Connected successfully! objId=$objId")
                promise.resolve(true)
            } else {
                Log.e(TAG, "Connection failed. Return code: $id")
                promise.reject("CONNECT_ERROR", "连接打印机失败 (code: $id)")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Exception during connection", e)
            promise.reject("CONNECT_ERROR", e.message ?: "连接打印机失败")
        }
    }

    @ReactMethod
    fun disconnect(promise: Promise) {
        try {
            if (objId > 0) {
                printApis?.CON_CloseDevices(objId)
                objId = 0
                promise.resolve(true)
            } else {
                promise.resolve(false)
            }
        } catch (e: Exception) {
            promise.reject("DISCONNECT_ERROR", e.message)
        }
    }

    @ReactMethod
    fun isConnected(promise: Promise) {
        val connected = objId > 0
        Log.d(TAG, "isConnected check: $connected")
        promise.resolve(connected)
    }

    @ReactMethod
    fun printData(data: ReadableMap, promise: Promise) {
        if (objId <= 0) {
            Log.e(TAG, "Print failed: objId=$objId (not connected)")
            promise.reject("NOT_CONNECTED", "Printer is not connected")
            return
        }

        try {
            Log.d(TAG, "Starting print job with objId=$objId")
            
            // Check print type preference (label or standard)
            // If printType is specified in data, use it; otherwise auto-detect
            val printType = data.getString("printType") ?: "auto"
            // Only RD-TB3 fully supports TSPL label printing
            val isLabelPrinter = printName.equals("RD-TB3", ignoreCase = true)
            
            val useLabelFormat = when (printType.lowercase()) {
                "label" -> isLabelPrinter // Only use TSPL if printer supports it
                "standard" -> false
                else -> false // Default to standard format for compatibility
            }
            
            Log.d(TAG, "Printer model: $printName, printType: $printType, useLabelFormat: $useLabelFormat")
            
            if (useLabelFormat) {
                // Use TSPL label printing format (only for RD-TB3)
                printLabelFormat(data, promise)
            } else {
                // Use standard ASCII printing format with optimized layout
                printStandardFormat(data, promise)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Print error", e)
            promise.reject("PRINT_ERROR", e.message ?: "打印失败")
        }
    }
    
    private fun printLabelFormat(data: ReadableMap, promise: Promise) {
        // For now, fallback to standard format since TSPL API signatures need verification
        // This will be implemented when we have access to RD-TB3 printer for testing
        Log.w(TAG, "TSPL label format requested but falling back to standard format for compatibility")
        printStandardFormat(data, promise)
    }
    
    /**
     * Convert text to bitmap and print as image
     * This is needed because some printers don't support text printing mode
     */
    private fun printAsBitmap(text: String, promise: Promise) {
        try {
            Log.d(TAG, "=== Starting bitmap printing ===")
            Log.d(TAG, "Input text length: ${text.length}")
            Log.d(TAG, "Input text preview (first 200 chars): ${text.take(200)}")
            Log.d(TAG, "Input text lines: ${text.split("\r\n", "\n").size}")
            Log.d(TAG, "Converting text to bitmap for printing...")
            
            // Calculate bitmap dimensions
            // Standard thermal printer width: 384 dots (48mm at 203 DPI)
            val printerWidth = 384
            val fontSize = 18f
            val lineSpacing = 22f
            val padding = 0 // Start from left edge for better compatibility
            val lines = text.split("\r\n", "\n").filter { it.isNotEmpty() }
            
            // Setup paint to measure text
            val paint = Paint().apply {
                color = Color.BLACK
                textSize = fontSize
                typeface = Typeface.MONOSPACE
                isAntiAlias = false // Better for thermal printing
            }
            
            // Calculate bitmap height based on actual text
            val textMetrics = paint.fontMetrics
            val actualLineHeight = (textMetrics.descent - textMetrics.ascent + lineSpacing).toInt()
            val bitmapHeight = (lines.size * actualLineHeight) + (padding * 2)
            
            Log.d(TAG, "Creating bitmap: ${printerWidth}x${bitmapHeight}, ${lines.size} lines")
            
            // Create bitmap with ARGB_8888 for better quality
            val bitmap = Bitmap.createBitmap(printerWidth, bitmapHeight, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.WHITE)
            
            // Draw text line by line
            var y = padding.toFloat() - textMetrics.ascent
            for (line in lines) {
                // Remove leading/trailing whitespace and measure
                val trimmedLine = line.trim()
                val textWidth = paint.measureText(trimmedLine)
                
                // Calculate X position to center or left-align
                // For thermal printers, usually left-align is better
                val x = padding.toFloat()
                
                if (textWidth > printerWidth - (padding * 2)) {
                    // Text too long, try to wrap or truncate
                    Log.w(TAG, "Line too long: '$trimmedLine' (${textWidth}px > ${printerWidth - padding * 2}px)")
                }
                
                // Draw text from left edge (with padding)
                canvas.drawText(trimmedLine, x, y, paint)
                y += actualLineHeight
                Log.d(TAG, "Drew line: '$trimmedLine' at x=$x, y=$y (width=${textWidth}px)")
            }
            
            // Verify bitmap: check if there are black pixels in the first few columns
            var leftSideBlackPixels = 0
            var leftSideBlackPixelDetails = mutableListOf<String>()
            for (x in 0 until minOf(50, printerWidth)) {
                for (y in 0 until minOf(50, bitmapHeight)) {
                    val pixel = bitmap.getPixel(x, y)
                    val red = Color.red(pixel)
                    val green = Color.green(pixel)
                    val blue = Color.blue(pixel)
                    val gray = (red + green + blue) / 3
                    if (gray < 128) {
                        leftSideBlackPixels++
                        if (leftSideBlackPixelDetails.size < 10) {
                            leftSideBlackPixelDetails.add("x=$x, y=$y, RGB=($red,$green,$blue), gray=$gray")
                        }
                    }
                }
            }
            Log.d(TAG, "Left side (first 50x50 pixels) black pixels: $leftSideBlackPixels")
            if (leftSideBlackPixelDetails.isNotEmpty()) {
                Log.d(TAG, "Left side black pixel details (first 10):")
                leftSideBlackPixelDetails.forEach { Log.d(TAG, "  $it") }
            }
            
            // Verify bitmap has content by checking a few pixels
            var blackPixelCount = 0
            var blackPixelDetails = mutableListOf<String>()
            for (x in 0 until minOf(100, printerWidth)) {
                for (y in 0 until minOf(100, bitmapHeight)) {
                    val pixel = bitmap.getPixel(x, y)
                    val red = Color.red(pixel)
                    val green = Color.green(pixel)
                    val blue = Color.blue(pixel)
                    val gray = (red + green + blue) / 3
                    if (gray < 128) {
                        blackPixelCount++
                        if (blackPixelDetails.size < 20) {
                            blackPixelDetails.add("x=$x, y=$y, RGB=($red,$green,$blue), gray=$gray")
                        }
                    }
                }
            }
            Log.d(TAG, "Bitmap created: ${bitmap.width}x${bitmap.height}, black pixels in sample: $blackPixelCount")
            if (blackPixelDetails.isNotEmpty()) {
                Log.d(TAG, "Black pixel details (first 20):")
                blackPixelDetails.forEach { Log.d(TAG, "  $it") }
            }
            
            // Check specific text positions - verify text was drawn
            // Calculate actual Y positions based on how text was drawn
            Log.d(TAG, "Checking text drawing positions:")
            var checkY = padding.toFloat() - textMetrics.ascent
            for (i in 0 until minOf(lines.size, 5)) {
                val line = lines[i].trim()
                if (line.isNotEmpty()) {
                    val actualY = checkY.toInt()
                    var lineBlackPixels = 0
                    // Check a range around the text baseline (text may span multiple pixels vertically)
                    for (yOffset in -5..5) {
                        val checkYPos = actualY + yOffset
                        if (checkYPos >= 0 && checkYPos < bitmapHeight) {
                            for (x in padding until minOf(padding + printerWidth / 2, printerWidth)) {
                                val pixel = bitmap.getPixel(x, checkYPos)
                                val gray = (Color.red(pixel) + Color.green(pixel) + Color.blue(pixel)) / 3
                                if (gray < 128) {
                                    lineBlackPixels++
                                }
                            }
                        }
                    }
                    Log.d(TAG, "  Line $i ('$line'): actualY=${actualY.toInt()}, black pixels in range: $lineBlackPixels")
                    checkY += actualLineHeight
                }
            }
            
            // Initialize printer
            Log.d(TAG, "Initializing printer for bitmap printing...")
            printApis?.CON_PageStart(objId)
            Log.d(TAG, "CON_PageStart sent")
            printApis?.ASCII_CtrlReset(objId)
            Log.d(TAG, "ASCII_CtrlReset sent")
            printApis?.ASCII_SetDensity(objId, 1, 6)
            Log.d(TAG, "ASCII_SetDensity(1, 6) sent")
            Thread.sleep(100)
            Log.d(TAG, "Printer initialization complete, starting bitmap transmission...")
            
            // Print bitmap using DRAW_PrintBitmap or similar method
            // Note: We need to check the actual API method name
            // For now, try to use ASCII_PrintString with bitmap data
            // Or use a bitmap printing method if available
            
            // Convert bitmap to bytes (monochrome format for thermal printer)
            val bitmapBytes = bitmapToMonochromeBytes(bitmap)
            Log.d(TAG, "Bitmap converted to monochrome bytes: ${bitmapBytes.size} bytes")
            
            // Send bitmap using ESC/POS command format
            // ESC * m nL nH d1...dk - Print raster bitmap (one row at a time)
            // m = 0 (8-dot single density), 1 (8-dot double density), 32 (24-dot single density), 33 (24-dot double density)
            val width = bitmap.width
            val height = bitmap.height
            val bytesPerRow = (width + 7) / 8
            
            // Use mode 0 (8-dot single density) for better compatibility and faster processing
            // Mode 0 = 8-dot single density (most compatible)
            // Mode 1 = 8-dot double density (slower, may cause timeout)
            val mode: Byte = 0 // Use single density for better compatibility
            val nL = (bytesPerRow and 0xFF).toByte()
            val nH = ((bytesPerRow shr 8) and 0xFF).toByte()
            
            Log.d(TAG, "Sending bitmap: mode=$mode (single density), bytesPerRow=$bytesPerRow, nL=$nL, nH=$nH")
            
            // Send bitmap row by row (ESC/POS requires each row to be sent separately)
            // IMPORTANT: Each ESC * command must be sent individually, not batched
            var rowsWithData = 0
            var totalDataBytes = 0
            var rowsWithDataDetails = mutableListOf<String>()
            var firstFewRowsDetails = mutableListOf<String>()
            
            Log.d(TAG, "Starting to send bitmap rows: total rows=$height, bytesPerRow=$bytesPerRow")
            
            for (row in 0 until height) {
                val rowStart = row * bytesPerRow
                val rowData = bitmapBytes.sliceArray(rowStart until (rowStart + bytesPerRow))
                
                // Check if row has any data (non-zero bytes)
                val hasData = rowData.any { it.toInt() != 0 }
                val nonZeroCount = rowData.count { it.toInt() != 0 }
                if (hasData) {
                    rowsWithData++
                    totalDataBytes += nonZeroCount
                    
                    // Store details of rows with data (limit to first 20)
                    if (rowsWithDataDetails.size < 20) {
                        val dataHex = rowData.take(16).joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
                        rowsWithDataDetails.add("Row $row: nonZero=$nonZeroCount/$bytesPerRow, hex=$dataHex")
                    }
                }
                
                // Store details of first few rows regardless of data
                if (row < 10) {
                    val dataHex = rowData.take(16).joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
                    firstFewRowsDetails.add("Row $row: hasData=$hasData, nonZero=$nonZeroCount/$bytesPerRow, hex=$dataHex")
                }
                
                // Build ESC/POS bitmap command for this row
                val command = ByteArray(5 + rowData.size)
                command[0] = 0x1B // ESC
                command[1] = 0x2A // *
                command[2] = mode
                command[3] = nL
                command[4] = nH
                System.arraycopy(rowData, 0, command, 5, rowData.size)
                
                // Verify command header
                if (row < 5) {
                    val headerHex = command.take(5).joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
                    Log.d(TAG, "Row $row command header: $headerHex (ESC * $mode nL=$nL nH=$nH)")
                }
                
                // Send row command individually
                val rowCommandString = String(command, Charsets.ISO_8859_1)
                try {
                    printApis?.ASCII_PrintString(objId, rowCommandString, "ISO-8859-1")
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to send row $row", e)
                }
                
                // Add small delay every 50 rows to prevent buffer overflow
                if ((row + 1) % 50 == 0) {
                    Thread.sleep(10)
                    Log.d(TAG, "Sent $row rows, pausing...")
                }
            }
            
            Log.d(TAG, "Bitmap sent via ESC/POS command (ESC * $mode, width=$width, height=$height, $height rows)")
            Log.d(TAG, "Rows with data: $rowsWithData out of $height, total data bytes: $totalDataBytes")
            if (firstFewRowsDetails.isNotEmpty()) {
                Log.d(TAG, "First 10 rows details:")
                firstFewRowsDetails.forEach { Log.d(TAG, "  $it") }
            }
            if (rowsWithDataDetails.isNotEmpty()) {
                Log.d(TAG, "Rows with data details (first 20):")
                rowsWithDataDetails.forEach { Log.d(TAG, "  $it") }
            }
            
            // Feed paper before ending page
            Log.d(TAG, "Sending feed paper command (3 lines)...")
            printApis?.ASCII_CtrlFeedLines(objId, 3)
            Log.d(TAG, "Feed paper command sent")
            
            // Wait longer for printer to process all bitmap data before ending page
            // Bitmap data can be large and printer needs time to process it
            Log.d(TAG, "Waiting for printer to process bitmap data (2 seconds)...")
            Thread.sleep(2000) // Wait 2 seconds for printer to process bitmap data
            
            Log.d(TAG, "Ending page...")
            printApis?.CON_PageEnd(objId)
            Log.d(TAG, "CON_PageEnd sent")
            printApis?.CON_PageSend(objId)
            Log.d(TAG, "CON_PageSend sent - bitmap print job sent, waiting for completion...")
            
            Log.d(TAG, "=== Bitmap transmission summary ===")
            Log.d(TAG, "  Total rows sent: $height")
            Log.d(TAG, "  Rows with data: $rowsWithData")
            Log.d(TAG, "  Total data bytes: $totalDataBytes")
            Log.d(TAG, "  Bytes per row: $bytesPerRow")
            Log.d(TAG, "  Mode: $mode (8-dot single density)")
            Log.d(TAG, "  Printer width: $printerWidth dots")
            Log.d(TAG, "  Bitmap height: $bitmapHeight pixels")
            
            // Wait for completion with longer timeout (bitmap printing takes longer)
            val jobStatus = printApis?.CON_QueryJobStatus(objId, 30000) ?: 0 // 30 second timeout for bitmap printing
            Log.d(TAG, "Bitmap print job status: $jobStatus (0=未连接, 1=超时, 2=打印完成, 3=缺纸, 4=异常)")
            
            when (jobStatus) {
                2 -> {
                    Log.d(TAG, "✅ Bitmap print completed successfully")
                    promise.resolve(true)
                }
                3 -> {
                    Log.e(TAG, "❌ Printer out of paper")
                    promise.reject("PRINT_ERROR", "打印机缺纸，请检查纸张")
                }
                1 -> {
                    Log.w(TAG, "⚠️ Print job timeout, but data was sent. Printer may be processing...")
                    // Still resolve as data was sent - printer might be slow
                    promise.resolve(true)
                }
                0 -> {
                    Log.e(TAG, "❌ Printer not connected")
                    promise.reject("PRINT_ERROR", "打印机未连接")
                }
                4 -> {
                    Log.e(TAG, "❌ Print job interrupted (possible paper jam)")
                    promise.reject("PRINT_ERROR", "打印任务被中断，可能卡纸，请检查打印机")
                }
                else -> {
                    Log.w(TAG, "⚠️ Unknown print job status: $jobStatus")
                    promise.resolve(true) // Resolve anyway as data was sent
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Bitmap printing error", e)
            throw e
        }
    }
    
    /**
     * Convert bitmap to monochrome byte array for thermal printer
     */
    private fun bitmapToMonochromeBytes(bitmap: Bitmap): ByteArray {
        val width = bitmap.width
        val height = bitmap.height
        val bytesPerRow = (width + 7) / 8 // Round up to nearest byte
        val totalBytes = bytesPerRow * height
        
        val bytes = ByteArray(totalBytes)
        var blackPixelCount = 0
        var sampleChecked = 0
        
        // Sample first few rows to verify conversion
        var sampleRows = 0
        var sampleRowData = mutableListOf<String>()
        
        for (y in 0 until height) {
            var rowHasData = false
            for (x in 0 until width) {
                val pixel = bitmap.getPixel(x, y)
                // For ARGB_8888, extract RGB components
                val red = Color.red(pixel)
                val green = Color.green(pixel)
                val blue = Color.blue(pixel)
                val gray = (red + green + blue) / 3
                val isBlack = gray < 200 // Use threshold 200 instead of 128 for better contrast
                
                if (isBlack) {
                    blackPixelCount++
                    rowHasData = true
                    val byteIndex = y * bytesPerRow + x / 8
                    // ESC/POS uses MSB first: bit 7 (leftmost) = pixel 0, bit 0 (rightmost) = pixel 7
                    // So for pixel at position x, we need bit (7 - (x % 8))
                    val bitIndex = 7 - (x % 8)
                    bytes[byteIndex] = (bytes[byteIndex].toInt() or (1 shl bitIndex)).toByte()
                    
                    // Log first few black pixels for debugging
                    if (blackPixelCount <= 10) {
                        Log.d(TAG, "Black pixel #$blackPixelCount: x=$x, y=$y, byteIndex=$byteIndex, bitIndex=$bitIndex, byte=${bytes[byteIndex].toInt() and 0xFF}")
                    }
                }
                
                // Sample check for first 1000 pixels
                if (sampleChecked < 1000) {
                    sampleChecked++
                }
            }
            
            // Log first few rows with data
            if (rowHasData && sampleRows < 5) {
                val rowStart = y * bytesPerRow
                val rowBytes = bytes.sliceArray(rowStart until (rowStart + bytesPerRow))
                val rowHex = rowBytes.take(8).joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
                sampleRowData.add("Row $y: $rowHex")
                sampleRows++
            }
        }
        
        Log.d(TAG, "Bitmap conversion: $blackPixelCount black pixels out of ${width * height} total pixels")
        Log.d(TAG, "Sample check: ${sampleChecked} pixels checked")
        if (sampleRowData.isNotEmpty()) {
            Log.d(TAG, "Sample rows with data (first 8 bytes each):")
            sampleRowData.forEach { Log.d(TAG, "  $it") }
        }
        
        // Verify byte array has non-zero data
        val nonZeroBytes = bytes.count { it.toInt() != 0 }
        Log.d(TAG, "Non-zero bytes in converted data: $nonZeroBytes out of ${bytes.size} (${(nonZeroBytes * 100.0 / bytes.size).toInt()}%)")
        
        // Check first few rows of converted bytes in detail
        Log.d(TAG, "First 5 rows of converted bytes (full row):")
        for (row in 0 until minOf(5, height)) {
            val rowStart = row * bytesPerRow
            val rowBytes = bytes.sliceArray(rowStart until (rowStart + bytesPerRow))
            val rowHex = rowBytes.joinToString(" ") { "%02X".format(it.toInt() and 0xFF) }
            val rowBinary = rowBytes.take(8).joinToString(" ") { 
                String.format("%8s", Integer.toBinaryString(it.toInt() and 0xFF)).replace(' ', '0')
            }
            val rowNonZero = rowBytes.count { it.toInt() != 0 }
            Log.d(TAG, "  Row $row: nonZero=$rowNonZero/$bytesPerRow, hex=$rowHex")
            if (rowNonZero > 0) {
                Log.d(TAG, "    Binary (first 8 bytes): $rowBinary")
            }
        }
        
        // Check if there's data at the beginning (left side) of the bitmap
        var leftSideDataRows = 0
        for (row in 0 until minOf(20, height)) {
            val rowStart = row * bytesPerRow
            val firstByte = bytes[rowStart]
            if (firstByte.toInt() != 0) {
                leftSideDataRows++
                if (leftSideDataRows <= 5) {
                    Log.d(TAG, "Row $row has data in first byte: 0x%02X".format(firstByte.toInt() and 0xFF))
                }
            }
        }
        Log.d(TAG, "Rows with data in first byte (left side): $leftSideDataRows out of ${minOf(20, height)}")
        
        // Verify we have some black pixels
        if (blackPixelCount == 0) {
            Log.e(TAG, "WARNING: Bitmap appears to be all white! Text may not have been drawn correctly.")
        } else {
            Log.d(TAG, "Bitmap conversion successful: $blackPixelCount black pixels found")
        }
        
        return bytes
    }
    
    private fun printStandardFormat(data: ReadableMap, promise: Promise) {
        try {
            // Check connection status before printing
            val isConnected = objId > 0
            if (!isConnected) {
                Log.e(TAG, "Printer not connected, cannot print (objId=$objId)")
                promise.reject("PRINT_ERROR", "打印机未连接")
                return
            }
            Log.d(TAG, "Printer connection status: connected (objId=$objId)")
            
            // Reset printer state before each print to ensure clean state
            // This is important for subsequent prints to work correctly
            Log.d(TAG, "Resetting printer state before print...")
            printApis?.ASCII_CtrlReset(objId)
            Thread.sleep(100) // Small delay to let printer reset
            
            // Wait for any previous print job to complete
            try {
                val previousJobStatus = printApis?.CON_QueryJobStatus(objId, 2000) ?: 0
                Log.d(TAG, "Previous job status check: $previousJobStatus")
                if (previousJobStatus == 1) {
                    // Previous job timed out, wait a bit more
                    Log.w(TAG, "Previous job may still be processing, waiting...")
                    Thread.sleep(500)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to check previous job status, continuing", e)
            }
            
            // Build print content from data fields
            val content = StringBuilder()
            
            // Check if there's a direct "content" field (for backward compatibility)
            val directContent = data.getString("content")
            if (directContent != null && directContent.isNotEmpty()) {
                content.append(directContent)
            } else {
                // Format data fields into printable string
                // Device Information Section
                val deviceModel = data.getString("deviceModel") ?: "-"
                val deviceName = data.getString("deviceName") ?: "-"
                val deviceNumber = data.getString("deviceNumber") ?: "-"
                val recordNumber = data.getString("recordNumber") ?: "-"
                
                // Collection Record Details
                val collectionLocation = data.getString("collectionLocation") ?: "-"
                val cleaningTimes = data.getString("cleaningTimes") ?: "-"
                val airtightness = data.getString("airtightness") ?: "-"
                val gasBagCapacity = data.getString("gasBagCapacity") ?: "-"
                val samplingFlow = data.getString("samplingFlow") ?: "-"
                val samplingTime = data.getString("samplingTime") ?: "-"
                
                // Format print content - only data, no title, no section headers
                // Device Information Section
                content.append("  型号: $deviceModel\r\n")
                content.append("  名称: $deviceName\r\n")
                content.append("  编号: $deviceNumber\r\n")
                
                // Collection Record Details Section
                content.append("  记录: $recordNumber\r\n")
                content.append("  地点: $collectionLocation\r\n")
                content.append("  时间: $samplingTime\r\n")
                content.append("  流量: $samplingFlow\r\n")
                content.append("  容量: $gasBagCapacity\r\n")
                content.append("  气密: $airtightness\r\n")
                content.append("  清洗: $cleaningTimes\r\n")
            }
            
            val printString = content.toString()
            Log.d(TAG, "Print content length: ${printString.length}")
            Log.d(TAG, "Print content preview: ${printString.take(200)}")
            
            // Convert text to bitmap and print using Demo's printPicture method
            Log.d(TAG, "Converting text to bitmap for printing...")
            
            // Force use of 384 pixels (standard for 58mm paper) to prevent truncation
            // Even if the printer supports 80mm (576px), using 384px ensures content fits on 58mm paper
            val printerWidth = 384
            val fontSize = 20f // Slightly larger for better readability on 384px width
            
            // Don't filter empty lines - we need to preserve them for proper spacing
            val lines = printString.split("\r\n", "\n")
            
            Log.d(TAG, "Forced printer width: $printerWidth pixels (58mm compatibility)")
            Log.d(TAG, "Split lines count: ${lines.size}")
            lines.forEachIndexed { index, line -> Log.d(TAG, "Line $index: '$line'") }
            
            val paint = Paint().apply {
                color = Color.BLACK
                textSize = fontSize
                typeface = Typeface.MONOSPACE
                isAntiAlias = false
            }
            
            val textMetrics = paint.fontMetrics
            // Use more accurate line height calculation
            // lineHeight should include leading space for proper line spacing
            val lineHeight = (textMetrics.bottom - textMetrics.top + textMetrics.leading).toInt()
            // Ensure minimum line height
            val minLineHeight = (fontSize * 1.2f).toInt()
            val finalLineHeight = maxOf(lineHeight, minLineHeight)
            
            Log.d(TAG, "Font size: $fontSize, Line height: $finalLineHeight (calculated: $lineHeight, min: $minLineHeight)")
            Log.d(TAG, "Text metrics - top: ${textMetrics.top}, bottom: ${textMetrics.bottom}, ascent: ${textMetrics.ascent}, descent: ${textMetrics.descent}, leading: ${textMetrics.leading}")
            
            // Calculate actual number of lines needed (including wrapping)
            // Use printerWidth - 40 for margins (20px on each side)
            val availableWidth = printerWidth - 40
            var actualLineCount = 0
            for (line in lines) {
                val trimmedLine = line.trim()
                if (trimmedLine.isEmpty()) {
                    actualLineCount++ // Empty lines still take space
                    continue
                }
                val textWidth = paint.measureText(trimmedLine)
                if (textWidth > availableWidth) {
                    // Count wrapped lines
                    val words = trimmedLine.split(" ")
                    var currentLine = ""
                    for (word in words) {
                        val testLine = if (currentLine.isEmpty()) word else "$currentLine $word"
                        if (paint.measureText(testLine) <= availableWidth) {
                            currentLine = testLine
                        } else {
                            if (currentLine.isNotEmpty()) {
                                actualLineCount++
                                currentLine = word
                            }
                        }
                    }
                    if (currentLine.isNotEmpty()) {
                        actualLineCount++
                    }
                } else {
                    actualLineCount++
                }
            }
            
            // Add extra padding at bottom only
            val topPadding = 0 // Minimized top padding to print at the very top
            val bottomPadding = 20
            val bitmapHeight = (actualLineCount * finalLineHeight) + topPadding + bottomPadding
            val bitmap = Bitmap.createBitmap(printerWidth, bitmapHeight, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(Color.WHITE)
            
            // Start y position: top padding + distance to baseline
            // -textMetrics.ascent gives the distance from top of line to baseline
            var y = topPadding - textMetrics.ascent
            
            Log.d(TAG, "Total lines: ${lines.size}, Actual line count: $actualLineCount, Bitmap height: $bitmapHeight")
            Log.d(TAG, "Starting y position: $y, Available width: $availableWidth")
            
            // Handle text wrapping for long lines to ensure content is fully visible
            for (line in lines) {
                val trimmedLine = line.trim()
                if (trimmedLine.isEmpty()) {
                    y += finalLineHeight // Empty lines still take space
                    continue
                }
                
                // Check if line needs to be wrapped
                val textWidth = paint.measureText(trimmedLine)
                if (textWidth > availableWidth) { // Use available width with margins
                    // Split long lines into multiple lines
                    val words = trimmedLine.split(" ")
                    var currentLine = ""
                    for (word in words) {
                        val testLine = if (currentLine.isEmpty()) word else "$currentLine $word"
                        if (paint.measureText(testLine) <= availableWidth) {
                            currentLine = testLine
                        } else {
                            if (currentLine.isNotEmpty()) {
                                canvas.drawText(currentLine, 20f, y, paint) // 20px left margin
                                y += finalLineHeight
                            }
                            currentLine = word
                        }
                    }
                    if (currentLine.isNotEmpty()) {
                        canvas.drawText(currentLine, 20f, y, paint) // 20px left margin
                        y += finalLineHeight
                    }
                } else {
                    canvas.drawText(trimmedLine, 20f, y, paint) // 20px left margin
                    y += finalLineHeight
                }
            }
            
            Log.d(TAG, "Final y position: $y, Bitmap height: $bitmapHeight")
            
            Log.d(TAG, "Bitmap created: ${bitmap.width}x${bitmap.height}")
            
            // Use Demo's printPicture method exactly as Demo:
            // Since bitmap width is 384, we don't scale up even if printer reports 576
            // This ensures 58mm compatibility
            Log.d(TAG, "Using Demo's printPicture method with 384px width...")
            val scale = 1.0f 
            val pageHeight = bitmap.height.toDouble()
            
            Log.d(TAG, "printWidth=$printerWidth, scale=$scale, pageHeight=$pageHeight")
            
            // Ensure printer is ready before starting new page
            Thread.sleep(50) // Small delay to ensure printer is ready
            
            printApis?.CON_PageStart(objId, pageHeight)
            printApis?.DRAW_SetPhotoThreshold(objId, 128) // Default threshold (Demo uses parameter)
            printApis?.DRAW_PrintPicture(objId, bitmap, 0.0, 0.0, scale.toDouble()) // Convert scale to Double
            printApis?.CON_PageEnd(objId)
            
            // Move to next label position automatically (for label paper with black marks or gaps)
            // IMPORTANT: ASCII_NextLabel must be called AFTER CON_PageEnd but BEFORE CON_PageSend
            // This is the correct order as shown in Demo's printTest_2 method
            Log.d(TAG, "Moving to next label position using ASCII_NextLabel (before CON_PageSend)...")
            try {
                printApis?.ASCII_NextLabel(objId)
                Log.d(TAG, "✅ ASCII_NextLabel sent - printer will automatically move to next label position")
            } catch (e: Exception) {
                Log.w(TAG, "ASCII_NextLabel failed, printer may not support label mode", e)
                // Fallback: use minimal feed lines if NextLabel is not supported
                Log.d(TAG, "Falling back to minimal feed lines (5 lines)")
                printApis?.ASCII_CtrlFeedLines(objId, 5)
            }
            
            // Send the page data (this includes the NextLabel command)
            printApis?.CON_PageSend(objId)
            
            // Wait for print job to complete
            Log.d(TAG, "Waiting for print job to complete...")
            try {
                Thread.sleep(1000) // Wait 1 second for print to start processing
                val jobStatus = printApis?.CON_QueryJobStatus(objId, 15000) ?: 0 // 15 second timeout
                Log.d(TAG, "Print job status: $jobStatus (0=未连接, 1=超时, 2=打印完成, 3=缺纸, 4=异常)")
                
                if (jobStatus == 2) {
                    Log.d(TAG, "Print job completed successfully")
                } else if (jobStatus == 1) {
                    Log.w(TAG, "Print job timeout, but data may have been sent")
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to query job status, assuming print was sent", e)
            }
            
            // Send cut command if printer supports it (ESC i - full cut)
            try {
                val cutCommand = byteArrayOf(0x1B, 0x69) // ESC i
                printApis?.ASCII_PrintString(objId, String(cutCommand, Charsets.ISO_8859_1), "ISO-8859-1")
                Log.d(TAG, "Cut command sent (ESC i)")
            } catch (e: Exception) {
                Log.w(TAG, "Failed to send cut command, continuing anyway", e)
            }
            
            Log.d(TAG, "✅ Print job sent using Demo's printPicture method with additional paper feed")
            promise.resolve(true)
            return
            
            // 1. Initialize printer (reset and set density)
            // Match Demo's approach: set density to 6 (Demo uses printDensity: 6)
            Log.d(TAG, "Initializing printer...")
            printApis?.CON_PageStart(objId)
            
            // Reset printer state
            printApis?.ASCII_CtrlReset(objId)
            Log.d(TAG, "Printer reset sent")
            
            // Set print density (1=heat level, 6=density level) - Match Demo's density 6
            printApis?.ASCII_SetDensity(objId, 1, 6)
            Log.d(TAG, "Print density set to (1, 6) - matching Demo")
            
            // Try setting character size to ensure text is visible
            // ESC ! n - Set character size (n = width*16 + height)
            // 0x00 = normal, 0x11 = double width and height
            try {
                val charSizeCommand = byteArrayOf(0x1B, 0x21, 0x00.toByte()) // ESC ! 0 = normal size
                printApis?.ASCII_PrintString(objId, String(charSizeCommand, Charsets.ISO_8859_1), "ISO-8859-1")
                Log.d(TAG, "Character size set to normal (ESC ! 0)")
            } catch (e: Exception) {
                Log.w(TAG, "Failed to set character size", e)
            }
            
            // Try setting double width and height for better visibility
            try {
                val charSizeCommand2 = byteArrayOf(0x1B, 0x21, 0x11.toByte()) // ESC ! 0x11 = double width and height
                printApis?.ASCII_PrintString(objId, String(charSizeCommand2, Charsets.ISO_8859_1), "ISO-8859-1")
                Log.d(TAG, "Character size set to double (ESC ! 0x11)")
            } catch (e: Exception) {
                Log.w(TAG, "Failed to set double character size", e)
            }
            
            // Small delay to ensure initialization completes
            Thread.sleep(100)
            
            // 2. Print content
            // Try sending simple ASCII text first to verify printer supports text mode
            Log.d(TAG, "Sending print content...")
            Log.d(TAG, "Original content length: ${printString.length}")
            Log.d(TAG, "Original content preview: ${printString.take(100)}")
            
            // First, send a simple ASCII test string to verify text printing works
            try {
                val testString = "TEST PRINT 123\r\n"
                Log.d(TAG, "Sending test ASCII string: $testString")
                printApis?.ASCII_PrintString(objId, testString, "ASCII")
                Log.d(TAG, "Test ASCII string sent successfully")
                Thread.sleep(50) // Small delay between prints
            } catch (e: Exception) {
                Log.e(TAG, "Failed to send test ASCII string", e)
            }
            
            // Then send the actual content with multiple encoding attempts
            var textSent = false
            val encodings = listOf("gb2312", "GBK", "UTF-8", "ASCII")
            
            for (encoding in encodings) {
                if (textSent) break
                try {
                    Log.d(TAG, "Attempting to print with encoding: $encoding")
                    // For ASCII encoding, convert non-ASCII chars to '?'
                    val contentToPrint = if (encoding == "ASCII") {
                        printString.map { if (it.code < 128) it else '?' }.joinToString("")
                    } else {
                        printString
                    }
                    printApis?.ASCII_PrintString(objId, contentToPrint, encoding)
                    Log.d(TAG, "Text sent successfully with encoding: $encoding")
                    textSent = true
                    Thread.sleep(50) // Small delay
                } catch (e: Exception) {
                    Log.w(TAG, "Failed to print with encoding $encoding", e)
                }
            }
            
            if (!textSent) {
                Log.e(TAG, "Failed to send text with all encoding methods")
            }
            
            // 3. Feed paper (Demo sends [27, 74, 0] which is ESC J 0 - feed 0 lines)
            // We'll use feed lines instead for better compatibility
            printApis?.ASCII_CtrlFeedLines(objId, 3)
            Log.d(TAG, "Feed paper command sent (3 lines)")
            
            // 4. Send cut command BEFORE PageEnd (Demo sends [27, 105] which is ESC i - full cut)
            // Add cut command to print content so it's sent with the page
            try {
                val cutCommand = byteArrayOf(0x1B, 0x69) // ESC i
                printApis?.ASCII_PrintString(objId, String(cutCommand, Charsets.ISO_8859_1), "ISO-8859-1")
                Log.d(TAG, "Cut command sent (ESC i) - before PageEnd")
            } catch (e: Exception) {
                Log.w(TAG, "Failed to send cut command, continuing anyway", e)
            }
            
            // 5. End page and send
            printApis?.CON_PageEnd(objId)
            printApis?.CON_PageSend(objId)
            
            Log.d(TAG, "Print commands executed: CON_PageStart -> ASCII_CtrlReset -> ASCII_SetDensity(6) -> ASCII_PrintString -> ASCII_CtrlFeedLines -> CON_PageEnd -> CON_PageSend -> ESC_i")
            
            // 4. Wait for print job to complete (with timeout)
            try {
                Log.d(TAG, "Waiting for print job to complete...")
                val jobStatus = printApis?.CON_QueryJobStatus(objId, 5000) ?: 0 // 5 second timeout
                Log.d(TAG, "Print job status: $jobStatus (0=未连接, 1=超时, 2=打印完成, 3=缺纸, 4=异常)")
                
                when (jobStatus) {
                    2 -> {
                        Log.d(TAG, "Print job completed successfully")
                        promise.resolve(true)
                    }
                    3 -> {
                        Log.e(TAG, "Printer out of paper")
                        promise.reject("PRINT_ERROR", "打印机缺纸，请检查纸张")
                    }
                    1 -> {
                        Log.w(TAG, "Print job timeout, but data may have been sent")
                        promise.resolve(true) // Still resolve as data was sent
                    }
                    0 -> {
                        Log.e(TAG, "Printer not connected")
                        promise.reject("PRINT_ERROR", "打印机未连接")
                    }
                    4 -> {
                        Log.e(TAG, "Print job interrupted")
                        promise.reject("PRINT_ERROR", "打印任务被中断")
                    }
                    else -> {
                        Log.w(TAG, "Unknown print job status: $jobStatus")
                        promise.resolve(true) // Resolve anyway as data was sent
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to query job status, assuming print was sent", e)
                // If query fails, assume data was sent successfully
                promise.resolve(true)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Standard print error", e)
            promise.reject("PRINT_ERROR", e.message ?: "打印失败")
        }
    }
    
    @ReactMethod
    fun checkManageStoragePermission(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            promise.resolve(Environment.isExternalStorageManager())
        } else {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun requestManageStoragePermission(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION)
                val uri = Uri.fromParts("package", reactContext.packageName, null)
                intent.data = uri
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                reactContext.startActivity(intent)
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("PERMISSION_ERROR", e.message)
            }
        } else {
            promise.resolve(true)
        }
    }

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val action = intent.action
            if (BluetoothDevice.ACTION_FOUND == action) {
                val device: BluetoothDevice? = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
                device?.let {
                    if (!foundDevices.contains(it)) {
                        foundDevices.add(it)
                        val params = Arguments.createMap()
                        params.putString("name", it.name)
                        params.putString("address", it.address)
                        Log.d(TAG, "Device found: ${it.name} - ${it.address}")
                        sendEvent("DeviceFound", params)
                    }
                }
            }
        }
    }

    private fun sendEvent(eventName: String, params: WritableMap?) {
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }
    
    private fun ensureLogDir() {
        try {
            val logDir = File(Environment.getExternalStorageDirectory(), "print/log")
            if (!logDir.exists()) {
                val created = logDir.mkdirs()
                Log.d(TAG, "Created log dir: $created, path: ${logDir.absolutePath}")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to create log dir", e)
        }
    }
}
