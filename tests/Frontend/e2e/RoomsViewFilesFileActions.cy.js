import { parseFormData } from "../support/utils/formData.js";
import { interceptIndefinitely } from "../support/utils/interceptIndefinitely.js";
import { _arrayBufferToBase64 } from "../support/utils/fileHelper.js";
describe("Rooms view files file actions", function () {
  beforeEach(function () {
    cy.init();
    cy.interceptRoomViewRequests();
    cy.interceptRoomFilesRequest(true);

    cy.setValidRememberedParticipantName("Laura Rivera");
  });

  it("upload file", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-files-upload-dialog"]').should("not.exist");
    cy.get('[data-test="room-files-upload-button"]').click();

    cy.get('[data-test="room-files-upload-dialog"]')
      .should("include.text", "rooms.files.upload")
      .should(
        "include.text",
        'app.file.allowed_formats_{"formats":"pdf, doc, docx, xls, xlsx, ppt, pptx, txt, rtf, odt, ods, odp, odg, odc, odi, jpg, jpeg, png"}',
      )
      .should("include.text", 'app.file.max_size_{"size":"30 MB"')
      .should("be.visible")
      .within(() => {
        cy.get('[data-test="drop-zone"]')
          .should("not.have.class", "cursor-wait")
          .and("have.text", "rooms.files.select_or_drag");
        cy.get('[data-test="progress-bar"]').should("not.exist");

        cy.get("#file").then((fileInput) => {
          cy.stub(fileInput[0], "click").as("fileInputClick");
        });

        cy.get('[data-test="upload-file-button"]')
          .should("be.visible")
          .and("not.have.class", "p-disabled")
          .and("include.text", "app.browse")
          .trigger("keyup", { key: "Enter" });

        // Check that button is connected to file input
        cy.get("@fileInputClick").should("be.calledOnce");

        const uploadFileRequest = interceptIndefinitely(
          "POST",
          "/api/v1/rooms/abc-def-123/files",
          {
            statusCode: 204,
          },
          "uploadFileRequest",
        );

        cy.fixture("roomFiles.json").then((roomFiles) => {
          roomFiles.data.push({
            id: 4,
            filename: "testFile.txt",
            download: false,
            use_in_meeting: false,
            is_start_file: false,
            uploaded: "2020-09-21T07:10:00.000000Z",
          });
          roomFiles.meta.per_page = 4;
          roomFiles.meta.to = 4;
          roomFiles.meta.total = 4;
          roomFiles.meta.total_no_filter = 4;

          cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
            statusCode: 200,
            body: roomFiles,
          }).as("roomFilesRequest");
        });

        cy.get("#file").selectFile(
          "tests/Playwright/test-data/files/testFile.txt",
          {
            force: true,
          },
        );

        // Check loading
        cy.get('[data-test="upload-file-button"]').should(
          "have.class",
          "p-disabled",
        );
        cy.get('[data-test="drop-zone"]')
          .should("have.class", "cursor-wait")
          .and("have.text", "testFile.txt");
        cy.get('[data-test="progress-bar"]')
          .should("be.visible")
          .then(() => {
            uploadFileRequest.sendResponse();
          });
      });

    // Check that file is uploaded correctly
    cy.wait("@uploadFileRequest").then((interception) => {
      const formData = parseFormData(
        interception.request.body,
        interception.request.headers,
      );
      const uploadedFile = formData.get("file");
      expect(uploadedFile.name).to.eql("testFile.txt");
      expect(uploadedFile.type).to.eql("text/plain");
      cy.fixture("files/testFile.txt", "base64").then((content) => {
        uploadedFile.arrayBuffer().then((arrayBuffer) => {
          const base64 = _arrayBufferToBase64(arrayBuffer);
          expect(content).to.eql(base64);
        });
      });
    });

    cy.wait("@roomFilesRequest");

    // Check that dialog stayed open and success message is shown
    cy.get('[data-test="room-files-upload-dialog"]')
      .should("be.visible")
      .within(() => {
        // Check that loading is finished
        cy.get('[data-test="upload-file-button"]').should(
          "not.have.class",
          "p-disabled",
        );
        cy.get('[data-test="drop-zone"]')
          .should("not.have.class", "cursor-wait")
          .and("have.text", "rooms.files.select_or_drag");
        cy.get('[data-test="progress-bar"]').should("not.exist");

        cy.get('[data-test="uploaded-file-message"]').should("have.length", 1);

        cy.get('[data-test="uploaded-file-message"]')
          .eq(0)
          .should("have.text", 'rooms.files.uploaded_{"name":"testFile.txt"}');

        cy.fixture("roomFiles.json").then((roomFiles) => {
          roomFiles.data.push({
            id: 4,
            filename: "testFile.txt",
            download: false,
            use_in_meeting: false,
            is_start_file: false,
            uploaded: "2020-09-21T07:10:00.000000Z",
          });
          roomFiles.data.push({
            id: 5,
            filename: "testFile2.txt",
            download: false,
            use_in_meeting: false,
            is_start_file: false,
            uploaded: "2020-09-21T07:10:00.000000Z",
          });
          roomFiles.meta.per_page = 5;
          roomFiles.meta.to = 5;
          roomFiles.meta.total = 5;
          roomFiles.meta.total_no_filter = 5;

          cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
            statusCode: 200,
            body: roomFiles,
          }).as("roomFilesRequest");
        });

        // Upload another file
        cy.get("#file").selectFile(
          "tests/Playwright/test-data/files/testFile2.txt",
          {
            force: true,
          },
        );
      });

    // Check that file is uploaded correctly
    cy.wait("@uploadFileRequest").then((interception) => {
      const formData = parseFormData(
        interception.request.body,
        interception.request.headers,
      );
      const uploadedFile = formData.get("file");
      expect(uploadedFile.name).to.eql("testFile2.txt");
      expect(uploadedFile.type).to.eql("text/plain");
      cy.fixture("files/testFile2.txt", "base64").then((content) => {
        uploadedFile.arrayBuffer().then((arrayBuffer) => {
          const base64 = _arrayBufferToBase64(arrayBuffer);
          expect(content).to.eql(base64);
        });
      });
    });

    cy.wait("@roomFilesRequest");

    // Check that dialog stayed open and success message is shown
    cy.get('[data-test="room-files-upload-dialog"]')
      .should("be.visible")
      .within(() => {
        cy.get('[data-test="uploaded-file-message"]').should("have.length", 2);

        cy.get('[data-test="uploaded-file-message"]')
          .eq(0)
          .should("have.text", 'rooms.files.uploaded_{"name":"testFile.txt"}');
        cy.get('[data-test="uploaded-file-message"]')
          .eq(1)
          .should("have.text", 'rooms.files.uploaded_{"name":"testFile2.txt"}');

        // Close dialog
        cy.get('[data-test="dialog-header-close-button"]').click();
      });

    cy.get('[data-test="room-files-upload-dialog"]').should("not.exist");

    // Check that new files are shown correctly
    cy.get('[data-test="room-file-item"]').should("have.length", 5);

    cy.get('[data-test="room-file-item"]')
      .eq(3)
      .should("include.text", "testFile.txt");
    cy.get('[data-test="room-file-item"]')
      .eq(3)
      .should("include.text", "Sep 21, 2020, 09:10");
    cy.get('[data-test="room-file-item"]')
      .eq(3)
      .should("include.text", "rooms.files.download_not_allowed");
    cy.get('[data-test="room-file-item"]')
      .eq(3)
      .should("include.text", "rooms.files.not_available_in_next_meeting");

    cy.get('[data-test="room-file-item"]')
      .eq(4)
      .should("include.text", "testFile2.txt");
    cy.get('[data-test="room-file-item"]')
      .eq(4)
      .should("include.text", "Sep 21, 2020, 09:10");
    cy.get('[data-test="room-file-item"]')
      .eq(4)
      .should("include.text", "rooms.files.download_not_allowed");
    cy.get('[data-test="room-file-item"]')
      .eq(4)
      .should("include.text", "rooms.files.not_available_in_next_meeting");
  });

  it("upload file errors", function () {
    // Check 413 error (payload too large)
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-files-upload-button"]').click();
    cy.get('[data-test="room-files-upload-dialog"]').should("be.visible");

    cy.intercept("POST", "/api/v1/rooms/abc-def-123/files", {
      statusCode: 413,
    }).as("uploadFileRequest");

    cy.get('[data-test="room-files-upload-dialog"]')
      .find("#file")
      .selectFile("tests/Playwright/test-data/files/testFile.txt", {
        force: true,
      });

    cy.wait("@uploadFileRequest");

    // Check that dialog stayed open and error message is shown
    cy.get('[data-test="room-files-upload-dialog"]')
      .should("be.visible")
      .and("include.text", "app.file.too_large");

    // Check 422 error (validation error)
    cy.intercept("POST", "/api/v1/rooms/abc-def-123/files", {
      statusCode: 422,
      body: {
        message: "The File must be a file of type: pdf, doc.",
        errors: {
          file: ["The File must be a file of type: pdf, doc."],
        },
      },
    }).as("uploadFileRequest");

    cy.get('[data-test="room-files-upload-dialog"]')
      .find("#file")
      .selectFile("tests/Playwright/test-data/files/testFile.txt", {
        force: true,
      });

    cy.wait("@uploadFileRequest");

    // Check that dialog stayed open and error message is shown
    cy.get('[data-test="room-files-upload-dialog"]')
      .should("be.visible")
      .and("include.text", "The File must be a file of type: pdf, doc.");

    // Check other errors
    cy.intercept("POST", "/api/v1/rooms/abc-def-123/files", {
      statusCode: 500,
      body: {
        message: "Test",
      },
    }).as("uploadFileRequest");

    cy.get('[data-test="room-files-upload-dialog"]')
      .find("#file")
      .selectFile("tests/Playwright/test-data/files/testFile.txt", {
        force: true,
      });

    cy.wait("@uploadFileRequest");

    // Check that dialog stays open and 422 error messages are hidden
    cy.get('[data-test="room-files-upload-dialog"]')
      .should("be.visible")
      .and("not.include.text", "The File must be a file of type: pdf, doc.");

    // Check that error message is shown
    cy.checkToastMessage([
      'app.flash.server_error.message_{"message":"Test"}',
      'app.flash.server_error.error_code_{"statusCode":500}',
    ]);

    // Close dialog
    cy.get('[data-test="dialog-header-close-button"]').click();

    // Check auth errors
    cy.checkRoomAuthErrors(
      () => {
        cy.get('[data-test="room-files-upload-button"]').click();
        cy.get('[data-test="room-files-upload-dialog"]')
          .should("be.visible")
          .find("#file")
          .selectFile("tests/Playwright/test-data/files/testFile.txt", {
            force: true,
          });
      },
      "POST",
      "/api/v1/rooms/abc-def-123/files",
      "files",
    );

    // Reload page
    cy.interceptRoomViewRequests();
    cy.interceptRoomFilesRequest(true);
    cy.reload();

    // Check 404 error (room not found)
    cy.interceptRoomIndexRequests();

    cy.intercept("POST", "/api/v1/rooms/abc-def-123/files", {
      statusCode: 404,
      body: {
        message: "model_not_found",
        model: "room",
        ids: ["abc-def-123"],
      },
    }).as("uploadFileRequest");

    cy.get('[data-test="room-files-upload-button"]').click();
    cy.get('[data-test="room-files-upload-dialog"]')
      .should("be.visible")
      .find("#file")
      .selectFile("tests/Playwright/test-data/files/testFile.txt", {
        force: true,
      });

    cy.wait("@uploadFileRequest");

    // Check that redirect to room index page worked
    cy.url().should("include", "/rooms").and("not.include", "abc-def-123");

    // Check that error message is shown
    cy.checkToastMessage([
      'app.flash.model_not_found.title_{"model":"app.model.room"}',
      'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
    ]);
  });

  it("delete file", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-file-item"]').should("have.length", 3);

    cy.get('[data-test="room-files-delete-dialog"]').should("not.exist");
    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-delete-button"]')
      .click();
    cy.get('[data-test="room-files-delete-dialog"]')
      .should("be.visible")
      .should("include.text", "rooms.files.delete")
      .should(
        "include.text",
        'rooms.files.confirm_delete_{"filename":"File1.pdf"}',
      );

    const deleteFileRequest = interceptIndefinitely(
      "DELETE",
      "/api/v1/rooms/abc-def-123/files/1",
      {
        statusCode: 204,
      },
      "deleteFileRequest",
    );

    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.data = roomFiles.data.slice(1, 3);
      roomFiles.meta.to = 2;
      roomFiles.meta.total = 2;
      roomFiles.meta.total_no_filter = 2;

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.get('[data-test="room-files-delete-dialog"]')
      .find('[data-test="dialog-continue-button"]')
      .should("have.text", "app.yes")
      .click();

    cy.get('[data-test="room-files-delete-dialog"]')
      .find('[data-test="dialog-continue-button"]')
      .should("be.disabled");

    cy.get('[data-test="room-files-delete-dialog"]')
      .find('[data-test="dialog-cancel-button"]')
      .should("have.text", "app.no")
      .and("be.disabled")
      .then(() => {
        deleteFileRequest.sendResponse();
      });

    cy.wait("@deleteFileRequest");
    cy.wait("@roomFilesRequest");

    // Check that file was deleted
    cy.get('[data-test="room-file-item"]').should("have.length", 2);

    // Check that dialog is closed
    cy.get('[data-test="room-files-delete-dialog"]').should("not.exist");
  });

  it("delete file errors", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    // Check with 404 error (file not found / already deleted)
    cy.get('[data-test="room-file-item"]')
      .eq(2)
      .find('[data-test="room-files-delete-button"]')
      .click();
    cy.get('[data-test="room-files-delete-dialog"]').should("be.visible");

    cy.intercept("DELETE", "/api/v1/rooms/abc-def-123/files/3", {
      statusCode: 404,
      body: {
        message: "model_not_found",
        model: "room_file",
        ids: [3],
      },
    }).as("deleteFileRequest");

    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.data = roomFiles.data.slice(0, 2);
      roomFiles.meta.to = 2;
      roomFiles.meta.total = 2;
      roomFiles.meta.total_no_filter = 2;

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.get('[data-test="room-files-delete-dialog"]')
      .find('[data-test="dialog-continue-button"]')
      .click();

    cy.wait("@deleteFileRequest");
    cy.wait("@roomFilesRequest");

    // Check that file is not shown anymore and dialog is closed
    cy.get('[data-test="room-files-delete-dialog"]').should("not.exist");
    cy.get('[data-test="room-file-item"]').should("have.length", 2);

    // Check that error message is shown
    cy.checkToastMessage("rooms.flash.file_gone");

    // Check with 500 error
    cy.get('[data-test="room-file-item"]')
      .eq(1)
      .find('[data-test="room-files-delete-button"]')
      .click();

    // Check that dialog is shown for the correct file
    cy.get('[data-test="room-files-delete-dialog"]')
      .should("be.visible")
      .should(
        "include.text",
        'rooms.files.confirm_delete_{"filename":"File2.pdf"}',
      );

    cy.intercept("DELETE", "/api/v1/rooms/abc-def-123/files/2", {
      statusCode: 500,
      body: {
        message: "Test",
      },
    }).as("deleteFileRequest");

    cy.get('[data-test="room-files-delete-dialog"]')
      .find('[data-test="dialog-continue-button"]')
      .click();

    cy.wait("@deleteFileRequest");

    // Check that error message gets shown
    cy.checkToastMessage([
      'app.flash.server_error.message_{"message":"Test"}',
      'app.flash.server_error.error_code_{"statusCode":500}',
    ]);

    // Check that dialog is still open and close it
    cy.get('[data-test="room-files-delete-dialog"]').should("be.visible");
    cy.get('[data-test="room-files-delete-dialog"]')
      .find('[data-test="dialog-cancel-button"]')
      .click();

    cy.get('[data-test="room-files-delete-dialog"]').should("not.exist");

    // Check auth errors
    cy.checkRoomAuthErrors(
      () => {
        cy.get('[data-test="room-file-item"]')
          .eq(0)
          .find('[data-test="room-files-delete-button"]')
          .click();
        cy.get('[data-test="room-files-delete-dialog"]')
          .should("be.visible")
          .find('[data-test="dialog-continue-button"]')
          .click();
      },
      "DELETE",
      "/api/v1/rooms/abc-def-123/files/1",
      "files",
    );

    // Reload page
    cy.interceptRoomViewRequests();
    cy.interceptRoomFilesRequest(true);
    cy.reload();

    // Check with 404 error (room not found)
    cy.interceptRoomIndexRequests();

    cy.intercept("DELETE", "/api/v1/rooms/abc-def-123/files/1", {
      statusCode: 404,
      body: {
        message: "model_not_found",
        model: "room",
        ids: ["abc-def-123"],
      },
    }).as("deleteFileRequest");

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-delete-button"]')
      .click();

    cy.get('[data-test="room-files-delete-dialog"]')
      .should("be.visible")
      .find('[data-test="dialog-continue-button"]')
      .click();

    cy.wait("@deleteFileRequest");

    // Check that redirect to room index page worked
    cy.url().should("include", "/rooms").and("not.include", "abc-def-123");

    // Check that error message is shown
    cy.checkToastMessage([
      'app.flash.model_not_found.title_{"model":"app.model.room"}',
      'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
    ]);
  });

  it("change file settings", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-files-configure-dialog"]').should("not.exist");
    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-configure-button"]')
      .click();

    cy.get('[data-test="room-files-configure-dialog"]')
      .should("be.visible")
      .and("include.text", "rooms.files.configure")
      .within(() => {
        cy.get('[data-test="download-field"]')
          .should("include.text", "rooms.files.downloadable")
          .find("#download")
          .should("be.checked")
          .click();

        cy.get('[data-test="use-in-meeting-field"]')
          .should("include.text", "rooms.files.available_in_next_meeting")
          .find("#use_in_meeting")
          .should("not.be.checked")
          .click();

        const editFileRequest = interceptIndefinitely(
          "PATCH",
          "/api/v1/rooms/abc-def-123/files/1",
          {
            statusCode: 204,
          },
          "editFileRequest",
        );

        cy.fixture("roomFiles.json").then((roomFiles) => {
          roomFiles.data[0].download = false;
          roomFiles.data[0].use_in_meeting = true;

          cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
            statusCode: 200,
            body: roomFiles,
          }).as("roomFilesRequest");
        });

        cy.get('[data-test="dialog-save-button"]')
          .should("have.text", "app.save")
          .click();

        // Check loading
        cy.get('[data-test="dialog-save-button"]').should("be.disabled");

        cy.get("#download").should("be.disabled");
        cy.get("#use_in_meeting").should("be.disabled");

        cy.get('[data-test="dialog-cancel-button"]')
          .should("have.text", "app.cancel")
          .and("be.disabled")
          .then(() => {
            editFileRequest.sendResponse();
          });
      });

    cy.wait("@editFileRequest").then((interception) => {
      expect(interception.request.body).to.eql({
        download: false,
        use_in_meeting: true,
      });
    });
    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-files-configure-dialog"]').should("not.exist");

    // Check that file settings were changed
    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .should("include.text", "rooms.files.download_not_allowed")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .and("not.include.text", "rooms.files.download_allowed")
      .and("not.include.text", "rooms.files.not_available_in_next_meeting");
  });

  it("change file settings errors", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    // Check with 404 error (file not found / already deleted)
    cy.get('[data-test="room-file-item"]')
      .eq(2)
      .find('[data-test="room-files-configure-button"]')
      .click();
    cy.get('[data-test="room-files-configure-dialog"]').should("be.visible");

    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/3", {
      statusCode: 404,
      body: {
        message: "model_not_found",
        model: "room_file",
        ids: [3],
      },
    }).as("editFileRequest");

    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.data = roomFiles.data.slice(0, 2);
      roomFiles.meta.to = 2;
      roomFiles.meta.total = 2;
      roomFiles.meta.total_no_filter = 2;

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.get('[data-test="room-files-configure-dialog"]')
      .find('[data-test="dialog-save-button"]')
      .click();

    cy.wait("@editFileRequest");
    cy.wait("@roomFilesRequest");

    // Check that file is not shown anymore and dialog is closed
    cy.get('[data-test="room-files-configure-dialog"]').should("not.exist");
    cy.get('[data-test="room-file-item"]').should("have.length", 2);

    // Check that error message is shown
    cy.checkToastMessage("rooms.flash.file_gone");

    // Check with 422 error
    cy.get('[data-test="room-file-item"]')
      .eq(1)
      .find('[data-test="room-files-configure-button"]')
      .click();
    cy.get('[data-test="room-files-configure-dialog"]').should("be.visible");

    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/2", {
      statusCode: 422,
      body: {
        message: "The Downloadable field is required. (and 2 more errors)",
        errors: {
          download: ["The Downloadable field is required."],
          use_in_meeting: ["The Use in the next meeting field is required."],
        },
      },
    }).as("editFileRequest");

    cy.get('[data-test="room-files-configure-dialog"]')
      .find('[data-test="dialog-save-button"]')
      .click();

    cy.wait("@editFileRequest");

    // Check that dialog stayed open and error message is shown
    cy.get('[data-test="room-files-configure-dialog"]')
      .should("be.visible")
      .and("include.text", "The Downloadable field is required.")
      .and("include.text", "The Use in the next meeting field is required.");

    // Check with 500 error
    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/2", {
      statusCode: 500,
      body: {
        message: "Test",
      },
    }).as("editFileRequest");

    cy.get('[data-test="room-files-configure-dialog"]')
      .find('[data-test="dialog-save-button"]')
      .click();

    cy.wait("@editFileRequest");

    // Check that dialog is still open and 422 error messages are hidden
    cy.get('[data-test="room-files-configure-dialog"]')
      .should("be.visible")
      .and("not.include.text", "The Downloadable field is required.")
      .and(
        "not.include.text",
        "The Use in the next meeting field is required.",
      );

    // Check that error message gets shown
    cy.checkToastMessage([
      'app.flash.server_error.message_{"message":"Test"}',
      'app.flash.server_error.error_code_{"statusCode":500}',
    ]);

    // Close dialog
    cy.get('[data-test="room-files-configure-dialog"]')
      .find('[data-test="dialog-cancel-button"]')
      .click();

    cy.get('[data-test="room-files-configure-dialog"]').should("not.exist");

    // Check auth errors
    cy.checkRoomAuthErrors(
      () => {
        cy.get('[data-test="room-file-item"]')
          .eq(0)
          .find('[data-test="room-files-configure-button"]')
          .click();
        cy.get('[data-test="room-files-configure-dialog"]')
          .should("be.visible")
          .find('[data-test="dialog-save-button"]')
          .click();
      },
      "PATCH",
      "/api/v1/rooms/abc-def-123/files/1",
      "files",
    );

    // Reload page
    cy.interceptRoomViewRequests();
    cy.interceptRoomFilesRequest(true);
    cy.reload();

    // Check with 404 error (room not found)
    cy.interceptRoomIndexRequests();

    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/1", {
      statusCode: 404,
      body: {
        message: "model_not_found",
        model: "room",
        ids: ["abc-def-123"],
      },
    }).as("editFileRequest");

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-configure-button"]')
      .click();

    cy.get('[data-test="room-files-configure-dialog"]')
      .should("be.visible")
      .find('[data-test="dialog-save-button"]')
      .click();

    cy.wait("@editFileRequest");

    // Check that redirect to room index page worked
    cy.url().should("include", "/rooms").and("not.include", "abc-def-123");

    // Check that error message is shown
    cy.checkToastMessage([
      'app.flash.model_not_found.title_{"model":"app.model.room"}',
      'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
    ]);
  });

  it("set start presentation file", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .should("include.text", "File1.pdf")
      .and("include.text", "rooms.files.not_available_in_next_meeting")
      .and("not.include.text", "rooms.files.start_file")
      .and("include.text", "rooms.files.not_available_in_next_meeting");

    cy.get('[data-test="room-file-item"]')
      .eq(1)
      .should("include.text", "File2.pdf")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .and("include.text", "rooms.files.start_file")
      .find('[data-test="room-files-start-file-button"]')
      .should("not.exist");

    const setAsStartFileRequest = interceptIndefinitely(
      "PATCH",
      "/api/v1/rooms/abc-def-123/files/1",
      {
        statusCode: 204,
      },
      "setAsStartFileRequest",
    );

    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.data[0].is_start_file = true;
      roomFiles.data[0].use_in_meeting = true;
      roomFiles.data[1].is_start_file = false;

      roomFiles.start_file = {
        ...roomFiles.data[0],
        room_id: "abc-def-123",
      };

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file")
      .click();

    // Check loading

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-start-file-button"]')
      .should("be.disabled")
      .then(() => {
        setAsStartFileRequest.sendResponse();
      });

    cy.wait("@setAsStartFileRequest").then((interception) => {
      expect(interception.request.body).to.eql({
        is_start_file: true,
      });
    });
    cy.wait("@roomFilesRequest");

    // Check that file is set as start file
    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .should("include.text", "rooms.files.start_file")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .find('[data-test="room-files-start-file-button"]')
      .should("not.exist");

    // Check that other file is not start file anymore
    cy.get('[data-test="room-file-item"]')
      .eq(1)
      .should("not.include.text", "rooms.files.start_file")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .find('[data-test="room-files-start-file-button"]')
      .should("be.visible")
      .and("have.text", "rooms.files.set_start_file");
  });

  it("set start presentation file errors", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    // Check with 404 error (file not found / already deleted)
    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/3", {
      statusCode: 404,
      body: {
        message: "model_not_found",
        model: "room_file",
        ids: [3],
      },
    }).as("setAsStartFileRequest");

    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.data = roomFiles.data.slice(0, 2);
      roomFiles.meta.to = 2;
      roomFiles.meta.total = 2;
      roomFiles.meta.total_no_filter = 2;

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.get('[data-test="room-file-item"]')
      .eq(2)
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file")
      .click();

    cy.wait("@setAsStartFileRequest");
    cy.wait("@roomFilesRequest");

    // Check that file is not shown anymore
    cy.get('[data-test="room-file-item"]').should("have.length", 2);

    // Check that error message is shown
    cy.checkToastMessage("rooms.flash.file_gone");

    // Check with 500 error
    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/1", {
      statusCode: 500,
      body: {
        message: "Test",
      },
    }).as("setAsStartFileRequest");

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file")
      .click();

    cy.wait("@setAsStartFileRequest");

    // Check that error message is shown
    cy.checkToastMessage([
      'app.flash.server_error.message_{"message":"Test"}',
      'app.flash.server_error.error_code_{"statusCode":500}',
    ]);

    // Check auth errors
    cy.checkRoomAuthErrors(
      () => {
        cy.get('[data-test="room-file-item"]')
          .eq(0)
          .find('[data-test="room-files-start-file-button"]')
          .click();
      },
      "PATCH",
      "/api/v1/rooms/abc-def-123/files/1",
      "files",
    );

    // Reload page
    cy.interceptRoomViewRequests();
    cy.interceptRoomFilesRequest(true);
    cy.reload();

    // Check with 404 error (room not found)
    cy.interceptRoomIndexRequests();

    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/1", {
      statusCode: 404,
      body: {
        message: "model_not_found",
        model: "room",
        ids: ["abc-def-123"],
      },
    }).as("setAsStartFileRequest");

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file")
      .click();

    cy.wait("@setAsStartFileRequest");

    // Check that redirect to room index page worked
    cy.url().should("include", "/rooms").and("not.include", "abc-def-123");

    // Check that error message is shown
    cy.checkToastMessage([
      'app.flash.model_not_found.title_{"model":"app.model.room"}',
      'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
    ]);
  });

  it("set system wide default presentation as start presentation", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-file-system-default"]')
      .should("include.text", "rooms.files.system_default")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .and("not.include.text", "rooms.files.start_file")
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file");

    cy.get('[data-test="room-file-item"]')
      .eq(1)
      .should("include.text", "File2.pdf")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .and("include.text", "rooms.files.start_file")
      .find('[data-test="room-files-start-file-button"]')
      .should("not.exist");

    const setSystemDefaultRequest = interceptIndefinitely(
      "PATCH",
      "/api/v1/rooms/abc-def-123/files/system_default",
      {
        statusCode: 204,
      },
      "setSystemDefaultRequest",
    );

    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.system_default.prefer_as_start = true;

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.get('[data-test="room-file-system-default"]')
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file")
      .click();

    // Check loading
    cy.get('[data-test="room-file-system-default"]')
      .find('[data-test="room-files-start-file-button"]')
      .should("be.disabled")
      .then(() => {
        setSystemDefaultRequest.sendResponse();
      });

    cy.wait("@setSystemDefaultRequest").then((interception) => {
      expect(interception.request.body).to.eql({
        prefer_as_start: true,
      });
    });
    cy.wait("@roomFilesRequest");

    // Check that system default file is set as start file
    cy.get('[data-test="room-file-system-default"]')
      .should("include.text", "rooms.files.start_file")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .find('[data-test="room-files-start-file-button"]')
      .should("not.exist");

    // Check that other file is not shown as start file anymore
    cy.get('[data-test="room-file-item"]')
      .eq(1)
      .should("not.include.text", "rooms.files.start_file")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .find('[data-test="room-files-start-file-button"]')
      .should("be.visible")
      .and("have.text", "rooms.files.set_start_file");
  });

  it("set system wide default presentation as start presentation errors", function () {
    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-file-item"]')
      .eq(1)
      .should("include.text", "rooms.files.start_file")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .find('[data-test="room-files-start-file-button"]')
      .should("not.exist");

    // Check with 404 error (system default file not set)
    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/system_default", {
      statusCode: 404,
      body: {
        message: "system_default_presentation_not_set",
      },
    }).as("setAsStartFileRequest");

    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.system_default.file = null;

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.get('[data-test="room-file-system-default"]')
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file")
      .click();

    cy.wait("@setAsStartFileRequest");
    cy.wait("@roomFilesRequest");

    // Check that system default file is not shown anymore
    cy.get('[data-test="room-file-system-default"]').should("not.exist");

    // Check that error message is shown
    cy.checkToastMessage("rooms.flash.default_presentation_not_set");

    // Check that other file is still the start file
    cy.get('[data-test="room-file-item"]')
      .eq(1)
      .should("include.text", "rooms.files.start_file")
      .and("include.text", "rooms.files.available_in_next_meeting")
      .find('[data-test="room-files-start-file-button"]')
      .should("not.exist");

    // Reload page with system default file set
    cy.interceptRoomViewRequests();
    cy.interceptRoomFilesRequest(true);
    cy.reload();

    cy.wait("@roomFilesRequest");

    // Check with 500 error
    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/system_default", {
      statusCode: 500,
      body: {
        message: "Test",
      },
    }).as("setAsStartFileRequest");

    cy.get('[data-test="room-file-system-default"]')
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file")
      .click();

    cy.wait("@setAsStartFileRequest");

    // Check that error message is shown
    cy.checkToastMessage([
      'app.flash.server_error.message_{"message":"Test"}',
      'app.flash.server_error.error_code_{"statusCode":500}',
    ]);

    // Check auth errors
    cy.checkRoomAuthErrors(
      () => {
        cy.get('[data-test="room-file-system-default"]')
          .find('[data-test="room-files-start-file-button"]')
          .click();
      },
      "PATCH",
      "/api/v1/rooms/abc-def-123/files/system_default",
      "files",
    );

    // Reload page
    cy.interceptRoomViewRequests();
    cy.interceptRoomFilesRequest(true);
    cy.reload();

    // Check with 404 error (room not found)
    cy.interceptRoomIndexRequests();

    cy.intercept("PATCH", "/api/v1/rooms/abc-def-123/files/system_default", {
      statusCode: 404,
      body: {
        message: "model_not_found",
        model: "room",
        ids: ["abc-def-123"],
      },
    }).as("setAsStartFileRequest");

    cy.get('[data-test="room-file-system-default"]')
      .find('[data-test="room-files-start-file-button"]')
      .should("have.text", "rooms.files.set_start_file")
      .click();

    cy.wait("@setAsStartFileRequest");

    // Check that redirect to room index page worked
    cy.url().should("include", "/rooms").and("not.include", "abc-def-123");

    // Check that error message is shown
    cy.checkToastMessage([
      'app.flash.model_not_found.title_{"model":"app.model.room"}',
      'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
    ]);
  });

  it("download file with terms of use", function () {
    cy.fixture("config.json").then((config) => {
      config.data.room.file_terms_of_use = "Test terms of use";

      cy.intercept("GET", "api/v1/config", {
        statusCode: 200,
        body: config,
      });
    });

    cy.intercept("GET", "api/v1/currentUser", {});
    cy.fixture("room.json").then((room) => {
      room.data.current_user = null;

      cy.intercept("GET", "api/v1/rooms/abc-def-123", {
        statusCode: 200,
        body: room,
      }).as("roomRequest");
    });

    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-download-button"]')
      .should("not.have.attr", "href");

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-download-button"]')
      .click();

    // Check that require terms of use info is shown
    cy.get('[data-test="terms-of-use-required-info"]')
      .should("be.visible")
      .and("have.text", "rooms.files.terms_of_use.required");

    // Focus on close button
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.get('[data-test="popover-close-button"]').should("have.focus");
    cy.get('[data-test="popover-close-button"]').click();
    cy.get('[data-test="terms-of-use-required-info"]').should("not.exist");

    // Focus should be back on the download button
    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-download-button"]')
      .should("have.focus");

    cy.get('[data-test="terms-of-use-message"]').find("#terms_of_use").click();

    cy.get('[data-test="terms-of-use-required-info"]').should("not.exist");

    cy.get('[data-test="room-file-item"]')
      .eq(0)
      .find('[data-test="room-files-download-button"]')
      .should(
        "have.attr",
        "href",
        "https://example.com/files/File1.pdf?signature=abc123",
      )
      .and("have.attr", "rel", "opener")
      .and("have.attr", "target", "_blank");
  });

  it("download file with access code errors", function () {
    cy.intercept("POST", "api/v1/rooms/abc-def-123/auth", {
      statusCode: 201,
      body: {
        data: {
          id: "roomAuthToken",
          type: 0,
        },
      },
    }).as("roomAuthRequest");

    cy.fixture("room.json").then((room) => {
      room.data.owner = { id: 2, name: "Max Doe" };

      cy.intercept("GET", "api/v1/rooms/abc-def-123*", {
        statusCode: 200,
        body: room,
      }).as("roomRequest");
    });

    cy.interceptRoomFilesRequest();

    cy.visit("/rooms/abc-def-123#accessCode=123456789");

    cy.wait("@roomAuthRequest");
    cy.wait("@roomRequest");
    cy.wait("@roomFilesRequest");

    // Check with invalid_auth_token error
    cy.fixture("room.json").then((room) => {
      room.data.owner = { id: 2, name: "Max Doe" };
      room.data.authenticated = false;

      cy.intercept("GET", "api/v1/rooms/abc-def-123*", {
        statusCode: 200,
        body: room,
      }).as("roomRequest");
    });

    cy.window().then(($window) => {
      const message = {
        type: "invalid_auth_token",
      };
      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that room auth token is reset
    cy.wait("@roomRequest").then((interception) => {
      expect(interception.request.query.room_auth_token).to.be.undefined;
      expect(interception.request.query.room_auth_token_type).to.be.undefined;
    });

    // Check if error message is shown and close it
    cy.checkToastMessage("rooms.flash.access_code_invalid");

    cy.contains("rooms.flash.access_code_invalid").should("be.visible");

    cy.fixture("room.json").then((room) => {
      room.data.owner = { id: 2, name: "Max Doe" };

      cy.intercept("GET", "api/v1/rooms/abc-def-123*", {
        statusCode: 200,
        body: room,
      }).as("roomRequest");
    });

    // Reload room (but without setting room auth token)
    cy.get('[data-test="reload-room-button"]').click();

    cy.wait("@roomRequest");
    cy.wait("@roomFilesRequest");

    // Check require_code error
    cy.fixture("room.json").then((room) => {
      room.data.owner = { id: 2, name: "Max Doe" };
      room.data.authenticated = false;

      cy.intercept("GET", "api/v1/rooms/abc-def-123*", {
        statusCode: 200,
        body: room,
      }).as("roomRequest");
    });

    cy.window().then(($window) => {
      const message = {
        type: "require_code",
      };
      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that room auth token is not set
    cy.wait("@roomRequest").then((interception) => {
      expect(interception.request.query.room_auth_token).to.be.undefined;
      expect(interception.request.query.room_auth_token_type).to.be.undefined;
    });

    // Check if error message is shown and close it
    cy.checkToastMessage("rooms.require_access_code");

    cy.contains("rooms.flash.access_code_invalid").should("not.exist");
    cy.get("#access-code").should("have.value", "");
  });

  it("download file with personalized link errors", function () {
    cy.intercept("GET", "api/v1/currentUser", {});
    cy.fixture("room.json").then((room) => {
      room.data.username = "Max Doe";
      room.data.current_user = null;

      cy.intercept("GET", "api/v1/rooms/abc-def-123*", {
        statusCode: 200,
        body: room,
      }).as("roomRequest");
    });

    cy.intercept("POST", "api/v1/rooms/abc-def-123/auth", {
      statusCode: 201,
      body: {
        data: {
          id: "roomAuthToken",
          type: 1,
        },
      },
    }).as("roomAuthRequest");

    // Visit room with personalized link
    cy.visit(
      "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
    );

    cy.wait("@roomAuthRequest");
    cy.wait("@roomRequest");
    cy.wait("@roomFilesRequest");

    // Check with invalid_auth_token error
    cy.intercept("POST", "api/v1/rooms/abc-def-123/auth", {
      statusCode: 401,
      body: {
        message: "invalid_personalized_link",
      },
    }).as("roomAuthRequest");

    cy.window().then(($window) => {
      const message = {
        type: "invalid_auth_token",
      };
      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    cy.wait("@roomAuthRequest");

    // Check that sessionStorage is cleared
    cy.window().should((win) => {
      expect(win.sessionStorage.getItem("roomPersonalizedLink_abc-def-123")).to
        .be.null;
    });

    // Check that error message is shown and url changed
    cy.checkToastMessage("rooms.flash.personalized_link_invalid");
    cy.contains("rooms.invalid_personalized_link").should("be.visible");

    cy.url().should("include", "/rooms/abc-def-123/invalid_personalized_link");

    // Check with guests only error
    cy.intercept("POST", "api/v1/rooms/abc-def-123/auth", {
      statusCode: 201,
      body: {
        data: {
          id: "roomAuthToken",
          type: 1,
        },
      },
    }).as("roomAuthRequest");

    cy.visit(
      "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
    );

    cy.wait("@roomAuthRequest");
    cy.wait("@roomRequest");
    cy.wait("@roomFilesRequest");

    // Check guests only error
    cy.window().then(($window) => {
      const message = {
        type: "guests_only",
      };
      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that the error message is shown
    cy.checkToastMessage("app.flash.guests_only");

    // Check that redirected to home page
    cy.url()
      .should("not.include", "/rooms/abc-def-123")
      .and("not.include", "/rooms");
  });

  it("download file errors", function () {
    cy.fixture("config.json").then((config) => {
      config.data.room.file_terms_of_use = "Test terms of use";
      config.data.general.base_url = Cypress.config("baseUrl");

      cy.intercept("GET", "api/v1/config", {
        statusCode: 200,
        body: config,
      });
    });

    cy.visit("/rooms/abc-def-123#tab=files");

    cy.wait("@roomFilesRequest");

    // Check file_not_found error (file not found / already deleted)
    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.data = roomFiles.data.slice(1, 3);
      roomFiles.meta.to = 2;
      roomFiles.meta.total = 2;
      roomFiles.meta.total_no_filter = 2;

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.window().then(($window) => {
      const message = {
        type: "file_not_found",
      };
      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that files are reloaded
    cy.wait("@roomFilesRequest");

    // Check that error message is shown and that file is not shown anymore
    cy.checkToastMessage("rooms.flash.file_gone");
    cy.get('[data-test="room-file-item"]').should("have.length", 2);

    // Check not_found error (not found / already deleted)
    cy.fixture("roomFiles.json").then((roomFiles) => {
      roomFiles.data = roomFiles.data.slice(1, 2);
      roomFiles.meta.to = 1;
      roomFiles.meta.total = 1;
      roomFiles.meta.total_no_filter = 1;

      cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
        statusCode: 200,
        body: roomFiles,
      }).as("roomFilesRequest");
    });

    cy.window().then(($window) => {
      const message = {
        type: "not_found",
      };
      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that files are reloaded
    cy.wait("@roomFilesRequest");

    // Check that error message is shown and that file is not shown anymore
    cy.checkToastMessage("rooms.flash.file_gone");
    cy.get('[data-test="room-file-item"]').should("have.length", 1);

    // Check forbidden error
    cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
      statusCode: 200,
      fixture: "roomFilesNoDetails.json",
    }).as("roomFilesRequest");

    cy.fixture("room.json").then((room) => {
      room.data.current_user = null;

      const reloadRoomRequest = interceptIndefinitely(
        "GET",
        "api/v1/rooms/abc-def-123",
        {
          statusCode: 200,
          body: room,
        },
        "reloadRoomRequest",
      );

      cy.window().then(($window) => {
        const message = {
          type: "forbidden",
        };
        $window.postMessage(message, Cypress.config("baseUrl"));
      });

      // Check that files are reloaded (because of error handling)
      cy.wait("@roomFilesRequest");

      // Check that error message is shown and file list is updated
      cy.checkToastMessage("rooms.flash.file_forbidden");

      cy.get('[data-test="room-file-item"]').should("have.length", 2);

      // Check that rest of the page is not yet updated
      cy.contains("auth.login").should("not.exist");

      cy.fixture("roomFilesNoDetails.json").then((roomFiles) => {
        roomFiles.data = roomFiles.data.slice(0, 1);
        roomFiles.meta.to = 1;
        roomFiles.meta.total = 1;
        roomFiles.meta.total_no_filter = 1;

        cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
          statusCode: 200,
          body: roomFiles,
        })
          .as("roomFilesRequest")
          .then(() => {
            reloadRoomRequest.sendResponse();
          });
      });

      // Check that room and files are reloaded (because of changes in the room (current_user))
      cy.wait("@reloadRoomRequest");
      cy.wait("@checkParticipantNameRequest");

      cy.get('[data-test="room-access-overlay"]').should("not.exist");

      cy.wait("@roomFilesRequest");

      // Check that file list was updated again
      cy.get('[data-test="room-file-item"]').should("have.length", 1);

      // Check that action buttons are hidden and download agreement message is shown
      cy.get('[data-test="room-files-upload-button"]').should("not.exist");
      cy.get('[data-test="terms-of-use-message"]').should("be.visible");
      cy.get('[data-test="room-file-item"]')
        .eq(0)
        .find('[data-test="room-files-download-button"]')
        .should("not.be.disabled");
      cy.get('[data-test="room-file-item"]')
        .eq(0)
        .find('[data-test="room-files-configure-button"]')
        .should("not.exist");
      cy.get('[data-test="room-file-item"]')
        .eq(0)
        .find('[data-test="room-files-delete-button"]')
        .should("not.exist");

      // Check that rest of the page is updated
      cy.contains("auth.login").should("be.visible");
    });

    // Check guests not allowed error
    cy.window().then(($window) => {
      const message = {
        type: "guests_not_allowed",
      };
      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that the error message is shown
    cy.contains("rooms.only_used_by_authenticated_users").should("be.visible");

    cy.interceptRoomViewRequests();
    cy.interceptRoomFilesRequest(true);

    cy.reload();

    cy.wait("@roomFilesRequest");

    // Check with no message
    // Intercept room files request again to check that it is not reloaded
    cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
      fixture: "roomFiles.json",
    }).as("reloadRoomFilesRequest");

    cy.window().then(($window) => {
      $window.postMessage(null, Cypress.config("baseUrl"));
    });

    // Check that files are still there and toast message is not shown
    cy.get('[data-test="room-file-item"]').should("have.length", 3);

    cy.get(".p-toast-message").should("not.exist");

    cy.window().then(($window) => {
      $window.postMessage(undefined, Cypress.config("baseUrl"));
    });

    // Check that files are still there and toast message is not shown
    cy.get('[data-test="room-file-item"]').should("have.length", 3);

    cy.get(".p-toast-message").should("not.exist");

    // Check with missing type
    cy.window().then(($window) => {
      const message = {};

      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that files are still there and toast message is not shown
    cy.get('[data-test="room-file-item"]').should("have.length", 3);

    cy.get(".p-toast-message").should("not.exist");

    cy.window().then(($window) => {
      const message = {
        type: null,
      };

      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that files are still there and toast message is not shown
    cy.get('[data-test="room-file-item"]').should("have.length", 3);

    cy.get(".p-toast-message").should("not.exist");

    // Check that files were not reloaded
    cy.get("@reloadRoomFilesRequest").should("be.null");

    // Check with different base_url
    cy.fixture("config.json").then((config) => {
      config.data.room.file_terms_of_use = "Test terms of use";
      config.data.general.base_url = "";

      cy.intercept("GET", "api/v1/config", {
        statusCode: 200,
        body: config,
      });
    });

    cy.interceptRoomFilesRequest(true);

    cy.reload();

    cy.wait("@roomFilesRequest");

    // Intercept room files request again to check that it is not reloaded
    cy.intercept("GET", "api/v1/rooms/abc-def-123/files*", {
      fixture: "roomFiles.json",
    }).as("reloadRoomFilesRequest");

    cy.window().then(($window) => {
      const message = {
        type: "file_not_found",
      };
      $window.postMessage(message, Cypress.config("baseUrl"));
    });

    // Check that files are still there and toast message is not shown
    cy.get('[data-test="room-file-item"]').should("have.length", 3);

    cy.get(".p-toast-message").should("not.exist");

    // Check that files were not reloaded
    cy.get("@reloadRoomFilesRequest").should("be.null");
  });
});
