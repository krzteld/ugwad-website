// ==========================================
// UGWAD CUSTOMER REVIEWS (displayed on shop.html)
//Member 3
// ==========================================

const reviewsDB = window.supabaseClient;
const reviewsList = document.getElementById("reviewsList");

async function loadReviews() {
    if (!reviewsList) return;

    try {
        if (!reviewsDB) throw new Error("Supabase connection is missing.");

        const { data: reviews, error } = await reviewsDB
            .from("reviews")
            .select("id, reviewer_name, product_purchased, rating, comment, created_at")
            .order("created_at", { ascending: false });

        if (error) throw error;

        reviewsList.innerHTML = "";

        if (!reviews || reviews.length === 0) {
            reviewsList.textContent = "No reviews yet. Order a buri craft and be the first to share your experience!";
            return;
        }

        reviews.forEach(review => {
            const card = document.createElement("div");
            card.className = "review-card";

            const name = document.createElement("h3");
            name.textContent = review.reviewer_name;

            const product = document.createElement("p");
            product.textContent = "Product: " + (review.product_purchased || "");

            const stars = document.createElement("div");
            stars.className = "stars";
            const rating = Math.max(0, Math.min(5, Number(review.rating) || 0));
            stars.textContent = "★".repeat(rating) + "☆".repeat(5 - rating);

            const comment = document.createElement("p");
            comment.textContent = review.comment;

            const date = document.createElement("small");
            if (review.created_at) {
                date.textContent = new Date(review.created_at).toLocaleDateString();
            }

            const editButton = document.createElement("button");
            editButton.textContent = "Edit";
            editButton.addEventListener("click", () => editReview(review));

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.className = "delete-btn";
            deleteButton.addEventListener("click", () => deleteReview(review));

            const actions = document.createElement("div");
            actions.className = "review-actions";
            actions.append(editButton, deleteButton);

            card.append(name, product, stars, comment, date, actions);
            reviewsList.appendChild(card);
        });

    } catch (error) {
        console.error("Loading reviews error:", error);
        reviewsList.textContent = "Unable to load reviews. Please try again later.";
    }
}

// Verify the review owner's PIN (their Order PIN) or the officer passcode
async function verifyReviewPIN(review) {
    const enteredPIN = prompt("Enter your 4-digit Order PIN:");
    if (enteredPIN === null) return false;

    const adminPIN = typeof CONFIG !== "undefined" ? CONFIG.ORG_PASSCODE : null;
    if (adminPIN && enteredPIN === adminPIN) return true;

    const { data, error } = await reviewsDB
        .from("reviews")
        .select("review_pin")
        .eq("id", review.id)
        .maybeSingle();

    if (error) throw error;

    if (!data || enteredPIN !== data.review_pin) {
        alert("Incorrect PIN. Access denied.");
        return false;
    }
    return true;
}

async function editReview(review) {
    try {
        const verified = await verifyReviewPIN(review);
        if (!verified) return;

        const newRating = prompt("Enter your new rating (1-5):", review.rating);
        if (newRating === null) return;

        const rating = Number(newRating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            alert("Rating must be between 1 and 5.");
            return;
        }

        const newComment = prompt("Enter your updated comment:", review.comment);
        if (newComment === null) return;

        if (!newComment.trim()) {
            alert("Comment cannot be empty.");
            return;
        }

        const { error } = await reviewsDB
            .from("reviews")
            .update({ rating: rating, comment: newComment.trim() })
            .eq("id", review.id);

        if (error) throw error;

        alert("Your review has been updated!");
        await loadReviews();

    } catch (error) {
        console.error("Update review error:", error);
        alert("Unable to update review: " + error.message);
    }
}

async function deleteReview(review) {
    try {
        const verified = await verifyReviewPIN(review);
        if (!verified) return;

        if (!confirmDelete("this review")) return;

        const { error } = await reviewsDB
            .from("reviews")
            .delete()
            .eq("id", review.id);

        if (error) throw error;

        alert("Your review has been deleted!");
        await loadReviews();

    } catch (error) {
        console.error("Delete review error:", error);
        alert("Unable to delete review: " + error.message);
    }
}

// CREATE A REVIEW (form on shop.html)
const reviewForm = document.getElementById("reviewForm");

if (reviewForm) {
    // Prefill the order code when coming from My Orders
    const orderFromUrl = new URLSearchParams(window.location.search).get("order");
    if (orderFromUrl) {
        document.getElementById("reviewOrderCode").value = orderFromUrl;
    }

    reviewForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        try {
            if (!reviewsDB) throw new Error("Supabase connection is missing.");

            const reviewerName = document.getElementById("reviewerName").value.trim();
            const orderCode = document.getElementById("reviewOrderCode").value.trim().toUpperCase();
            const rating = Number(document.getElementById("reviewRating").value);
            const comment = document.getElementById("reviewComment").value.trim();
            const reviewPin = document.getElementById("reviewPin").value.trim();

            if (!reviewerName || !orderCode || !rating || !comment || !reviewPin) {
                alert("Please complete all review fields.");
                return;
            }

            if (!/^\d{4}$/.test(reviewPin)) {
                alert("Please enter a valid 4-digit PIN.");
                return;
            }

            // Verify the order exists and the PIN matches
            const { data: order, error: orderError } = await reviewsDB
                .from("orders")
                .select("product_name, status, order_pin")
                .eq("order_code", orderCode)
                .maybeSingle();

            if (orderError) throw orderError;

            if (!order || String(order.order_pin).trim() !== reviewPin) {
                alert("Order code or PIN is incorrect.");
                return;
            }

            if (order.status !== "Completed") {
                alert("You can review only after your order is Completed. Current status: " + order.status);
                return;
            }

            // One review per order
            const { data: existing, error: existingError } = await reviewsDB
                .from("reviews")
                .select("id")
                .eq("order_code", orderCode)
                .maybeSingle();

            if (existingError) throw existingError;

            if (existing) {
                alert("This order already has a review.");
                return;
            }

            const { error } = await reviewsDB.from("reviews").insert([{
                reviewer_name: reviewerName,
                product_purchased: order.product_name,
                order_code: orderCode,
                rating: rating,
                comment: comment,
                review_pin: reviewPin
            }]);

            if (error) throw error;

            alert("Thank you for sharing your experience!");
            reviewForm.reset();
            await loadReviews();

        } catch (error) {
            console.error("Create review error:", error);
            alert("Unable to submit review: " + error.message);
        }
    });
}
loadReviews();
